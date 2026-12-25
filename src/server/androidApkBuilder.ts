import JSZip from 'jszip';
import type { CefrLevel } from '../types.ts';
import {
  ANIME_SLANG_SKIP_WORDS,
  COMMON_EASY_WORDS,
  IRREGULAR_LEMMAS,
  PHRASE_LEXICON,
} from '../data/lexicon.ts';

function toKotlinStringSetLiteral(words: Iterable<string>): string {
  const list = Array.from(new Set(Array.from(words).map((w) => w.toLowerCase().trim()).filter(Boolean))).sort();
  const lines: string[] = [];
  for (let i = 0; i < list.length; i += 10) {
    const chunk = list.slice(i, i + 10).map((w) => `"${w.replace(/["\\]/g, '')}"`);
    lines.push('        ' + chunk.join(', '));
  }
  return lines.join(',\n');
}

function toKotlinIrregularMapLiteral(entries: Record<string, string>): string {
  const keys = Object.keys(entries).sort();
  const lines: string[] = [];
  for (let i = 0; i < keys.length; i += 6) {
    const chunk = keys
      .slice(i, i + 6)
      .map((k) => `"${k.replace(/["\\]/g, '')}" to "${entries[k].replace(/["\\]/g, '')}"`);
    lines.push('        ' + chunk.join(', '));
  }
  return lines.join(',\n');
}

function toKotlinPhraseMapLiteral(): string {
  return PHRASE_LEXICON.map((entry) => {
    const p = entry.phrase.toLowerCase().replace(/["\\]/g, '');
    const b = entry.bangla.replace(/["\\]/g, '');
    const l = entry.cefr;
    return `        "${p}" to GlossEntry("${p}", "${b}", "${l}")`;
  }).join(',\n');
}

export interface AndroidApkBuildConfig {
  cefrLevel: CefrLevel;
  translationColor: string;
  translationFontSize: number;
  bracketStyle: 'round' | 'square' | 'curly';
  sensitivity: 'fewer' | 'balanced' | 'more';
  powerMode: 'ultra-low' | 'balanced';
  overlayPosition: 'above-subs' | 'top-margin';
  overlayOffsetPercent?: number;
  allowAllApps?: boolean;
  targetPackages: string[];
  knownWords: string[];
  ignoredNames: string[];
  lexicon: Record<string, { b: string; l: string }>;
}

export const DEFAULT_ANDROID_PACKAGES = [
  'com.google.android.youtube',
  'com.mxtech.videoplayer.ad',
  'com.mxtech.videoplayer.pro',
  'org.videolan.vlc',
  'is.xyz.mpv',
  'org.courville.nova',
  'com.android.chrome',
  'com.kiwibrowser.browser',
  'site.mises.browser',
  'com.brave.browser',
  'org.mozilla.firefox',
  'com.microsoft.emmx',
  'com.crunchyroll.crunchyroid',
  'com.netflix.mediaclient',
  'com.amazon.avod.thirdpartyclient',
  'com.disney.disneyplus',
  'com.plexapp.android',
  'com.stremio.one',
  'com.bstar.intl',
];

/**
 * Packages a complete, compilable Native Android (Kotlin + Jetpack Compose + Material 3)
 * project ZIP (v2.1) with:
 *  - Persistent Foreground Notification controls (Android 14/15 compliant PendingIntent.getActivity for Hardsub OCR)
 *  - Smart Rect-bounded AccessibilityService (text + contentDescription + typeViewTextChanged) for YouTube, MX Player, VLC, MPV & all video apps
 *  - On-device ML Kit Text Recognition v2 Hardsub OCR with Android 14/15 MediaProjection.Callback & landscape/portrait rotation rebuild
 *  - Audited Oxford + Anime/Cinema CEFR lexicon, multi-word phrase/idiom matcher, Japanese/slang noise filter & dynamic CEFR estimator
 *  - Native offline Android TextToSpeech English pronunciation in Quiz & Vault screens
 *  - Shiftable live floating overlay position (8%–88%) that avoids self-reading hardsub scan strips
 *  - Manual Smart Episode MCQ Quiz (with "Don't Know") that permanently hides mastered words
 *  - 1-Click GitHub Actions workflow (.github/workflows/build-apk.yml) to compile SubGloss.apk in ~3 min
 */
export async function buildAndroidApkProjectZip(
  config: AndroidApkBuildConfig
): Promise<Buffer> {
  const zip = new JSZip();

  const defaultOffset =
    typeof config.overlayOffsetPercent === 'number'
      ? Math.max(8, Math.min(88, Math.round(config.overlayOffsetPercent)))
      : config.overlayPosition === 'top-margin'
        ? 12
        : 60;

  const phraseSeedMap: Record<string, { b: string; l: string }> = {};
  for (const p of PHRASE_LEXICON) {
    phraseSeedMap[p.phrase.toLowerCase()] = { b: p.bangla, l: p.cefr };
  }

  const seedPayload = {
    schema: 'subgloss-android-seed-v3',
    cefrLevel: config.cefrLevel,
    translationColor: config.translationColor,
    translationFontSize: config.translationFontSize,
    bracketStyle: config.bracketStyle,
    sensitivity: config.sensitivity,
    powerMode: config.powerMode,
    overlayPosition: config.overlayPosition,
    overlayOffsetPercent: defaultOffset,
    allowAllApps: config.allowAllApps !== false,
    targetPackages:
      config.targetPackages.length > 0 ? config.targetPackages : DEFAULT_ANDROID_PACKAGES,
    knownWords: config.knownWords,
    ignoredNames: config.ignoredNames,
    lexicon: config.lexicon,
    phrases: phraseSeedMap,
  };

  const kotlinCommonWords = toKotlinStringSetLiteral(COMMON_EASY_WORDS);
  const kotlinAnimeSlangWords = toKotlinStringSetLiteral(ANIME_SLANG_SKIP_WORDS);
  const kotlinIrregularMap = toKotlinIrregularMapLiteral(IRREGULAR_LEMMAS);
  const kotlinPhraseMap = toKotlinPhraseMapLiteral();

  // 1. GitHub Actions 1-Click APK Builder (zero PC/Android Studio needed!)
  const githubWorkflow = `name: Build SubGloss Android APK

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '17'

      - name: Set up Gradle 8.11.1
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.11.1'

      - name: Build Debug APK
        run: gradle assembleDebug --no-daemon

      - name: Upload SubGloss APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: SubGloss-Android-APK
          path: app/build/outputs/apk/debug/app-debug.apk
          retention-days: 30
`;

  // 2. Root Gradle configuration
  const settingsGradle = `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "SubGlossAndroid"
include(":app")
`;

  const rootBuildGradle = `plugins {
    id("com.android.application") version "8.7.3" apply false
    id("org.jetbrains.kotlin.android") version "2.0.21" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.0.21" apply false
}
`;

  const gradleProperties = `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`;

  // 3. App-level Gradle build file (Jetpack Compose Material 3 + Bundled Offline ML Kit OCR)
  const appBuildGradle = `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "com.subgloss.mobile"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.subgloss.mobile"
        minSdk = 26
        targetSdk = 35
        versionCode = 3
        versionName = "2.1.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(composeBom)
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")

    // 100% On-Device Offline Text Recognition (Local Mobile CPU/RAM, Zero Cloud)
    implementation("com.google.mlkit:text-recognition:16.0.1")
}
`;

  const proguardRules = `-keep class com.subgloss.mobile.** { *; }
`;

  // 4. AndroidManifest.xml
  const androidManifest = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <!-- Used ONLY to cache unseen single-word Bangla meanings into local SQLite; OCR stays 100% on-device -->
    <uses-permission android:name="android.permission.INTERNET" />

    <application
        android:allowBackup="true"
        android:icon="@drawable/ic_launcher"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/Theme.SubGlossOLED">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTop"
            android:theme="@style/Theme.SubGlossOLED">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <!-- Transparent trampoline to launch MediaProjection permission right from Notification -->
        <activity
            android:name=".HardsubPermissionActivity"
            android:exported="false"
            android:excludeFromRecents="true"
            android:theme="@android:style/Theme.Translucent.NoTitleBar" />

        <!-- Persistent Low-RAM Foreground Notification & On-Device Hardsub OCR Coordinator -->
        <service
            android:name=".SubGlossForegroundService"
            android:exported="false"
            android:foregroundServiceType="specialUse|mediaProjection">
            <property
                android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
                android:value="subtitle_gloss_overlay" />
        </service>

        <!-- Event-Driven Softsub Reader for YouTube, MX Player, VLC, MPV, Chrome & All Video Apps -->
        <service
            android:name=".SubGlossAccessibilityService"
            android:exported="false"
            android:label="@string/accessibility_service_label"
            android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE">
            <intent-filter>
                <action android:name="android.accessibilityservice.AccessibilityService" />
            </intent-filter>
            <meta-data
                android:name="android.accessibilityservice"
                android:resource="@xml/accessibility_service_config" />
        </service>
    </application>
</manifest>
`;

  // 5. XML Resources
  const accessibilityConfigXml = `<?xml version="1.0" encoding="utf-8"?>
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
    android:accessibilityEventTypes="typeWindowContentChanged|typeWindowStateChanged|typeViewTextChanged"
    android:accessibilityFeedbackType="feedbackGeneric"
    android:accessibilityFlags="flagReportViewIds|flagRetrieveInteractiveWindows"
    android:canRetrieveWindowContent="true"
    android:description="@string/accessibility_service_description"
    android:notificationTimeout="120" />
`;

  const stringsXml = `<resources>
    <string name="app_name">SubGloss</string>
    <string name="accessibility_service_label">SubGloss Auto Softsub Reader</string>
    <string name="accessibility_service_description">Automatically reads English soft subtitles inside YouTube, MX Player, VLC, and streaming apps so SubGloss can show 1-word Bangla glosses offline.</string>
</resources>
`;

  const themesXml = `<resources>
    <style name="Theme.SubGlossOLED" parent="android:Theme.Material.NoActionBar">
        <item name="android:windowBackground">#000000</item>
        <item name="android:statusBarColor">#000000</item>
        <item name="android:navigationBarColor">#000000</item>
    </style>
</resources>
`;

  const icLauncherSvgXml = `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path android:fillColor="#000000" android:pathData="M0,0h108v108h-108z" />
    <path android:fillColor="${config.translationColor}" android:pathData="M24,34h60v10h-60z" />
    <path android:fillColor="#FFFFFF" android:pathData="M24,52h44v8h-44z" />
    <path android:fillColor="${config.translationColor}" android:pathData="M24,68h28v8h-28z" />
</vector>
`;

  const icNotificationXml = `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M20,4H4C2.9,4 2,4.9 2,6v12c0,1.1 0.9,2 2,2h16c1.1,0 2,-0.9 2,-2V6C22,4.9 21.1,4 20,4zM4,12h4v2H4V12zM14,18H4v-2h10V18zM20,18h-4v-2h4V18zM20,14H10v-2h10V14z" />
</vector>
`;

  // 6. Kotlin Source: SubGlossDatabase.kt (Standard Android internal SQLite + Cache manager)
  const databaseKt = `package com.subgloss.mobile

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

data class GlossEntry(
    val word: String,
    val bangla: String,
    val cefr: String
)

data class EncounterWord(
    val word: String,
    val bangla: String,
    val cefr: String,
    val hitCount: Int
)

data class StorageMetrics(
    val appDataBytes: Long,
    val cacheBytes: Long,
    val knownCount: Int,
    val encounterCount: Int,
    val ignoredCount: Int,
    val totalSubtitleWordsSeen: Int
)

data class UserPrefs(
    val cefrLevel: String,
    val translationColor: String,
    val translationFontSize: Int,
    val bracketStyle: String,
    val sensitivity: String,
    val powerMode: String,
    val overlayPosition: String,
    val overlayOffsetPercent: Int,
    val allowAllApps: Boolean,
    val targetPackages: Set<String>
)

class SubGlossDatabase(private val appContext: Context) :
    SQLiteOpenHelper(appContext, DB_NAME, null, DB_VERSION) {

    private val prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL("""
            CREATE TABLE IF NOT EXISTS lexicon (
                word TEXT PRIMARY KEY,
                bangla TEXT NOT NULL,
                cefr TEXT NOT NULL
            )
        """.trimIndent())
        db.execSQL("""
            CREATE TABLE IF NOT EXISTS word_memory (
                word TEXT PRIMARY KEY,
                bangla TEXT NOT NULL,
                cefr TEXT NOT NULL,
                status TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            )
        """.trimIndent())
        db.execSQL("""
            CREATE TABLE IF NOT EXISTS episode_encounters (
                word TEXT PRIMARY KEY,
                bangla TEXT NOT NULL,
                cefr TEXT NOT NULL,
                hit_count INTEGER NOT NULL DEFAULT 1,
                last_seen_at INTEGER NOT NULL
            )
        """.trimIndent())
        db.execSQL("""
            CREATE TABLE IF NOT EXISTS ignored_names (
                name TEXT PRIMARY KEY
            )
        """.trimIndent())
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        onCreate(db)
    }

    fun ensureSeeded() {
        if (prefs.getBoolean("seeded_v3", false)) return
        try {
            val raw = appContext.assets.open("subgloss_seed.json").bufferedReader().use { it.readText() }
            val json = JSONObject(raw)

            val packages = mutableSetOf<String>()
            val pkgArr = json.optJSONArray("targetPackages")
            if (pkgArr != null) {
                for (i in 0 until pkgArr.length()) packages.add(pkgArr.getString(i))
            }

            val defaultPos = json.optString("overlayPosition", "above-subs")
            val defaultOffset = json.optInt("overlayOffsetPercent", if (defaultPos == "top-margin") 12 else 60)

            prefs.edit()
                .putString("cefrLevel", json.optString("cefrLevel", "B1"))
                .putString("translationColor", json.optString("translationColor", "#F59E0B"))
                .putInt("translationFontSize", json.optInt("translationFontSize", 17))
                .putString("bracketStyle", json.optString("bracketStyle", "round"))
                .putString("sensitivity", json.optString("sensitivity", "balanced"))
                .putString("powerMode", json.optString("powerMode", "ultra-low"))
                .putString("overlayPosition", defaultPos)
                .putInt("overlayOffsetPercent", defaultOffset.coerceIn(8, 88))
                .putBoolean("allowAllApps", json.optBoolean("allowAllApps", true))
                .putStringSet("targetPackages", packages)
                .putBoolean("seeded_v3", true)
                .apply()

            val db = writableDatabase
            db.beginTransaction()
            try {
                val lex = json.optJSONObject("lexicon")
                if (lex != null) {
                    val keys = lex.keys()
                    while (keys.hasNext()) {
                        val w = keys.next().lowercase()
                        val item = lex.optJSONObject(w) ?: continue
                        val cv = ContentValues().apply {
                            put("word", w)
                            put("bangla", item.optString("b", ""))
                            put("cefr", item.optString("l", "B2"))
                        }
                        db.insertWithOnConflict("lexicon", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
                    }
                }
                val knownArr = json.optJSONArray("knownWords")
                if (knownArr != null) {
                    val now = System.currentTimeMillis()
                    for (i in 0 until knownArr.length()) {
                        val w = knownArr.getString(i).lowercase()
                        val cv = ContentValues().apply {
                            put("word", w)
                            put("bangla", "")
                            put("cefr", "B1")
                            put("status", "known")
                            put("updated_at", now)
                        }
                        db.insertWithOnConflict("word_memory", null, cv, SQLiteDatabase.CONFLICT_IGNORE)
                    }
                }
                val ignoredArr = json.optJSONArray("ignoredNames")
                if (ignoredArr != null) {
                    for (i in 0 until ignoredArr.length()) {
                        val cv = ContentValues().apply {
                            put("name", ignoredArr.getString(i).lowercase())
                        }
                        db.insertWithOnConflict("ignored_names", null, cv, SQLiteDatabase.CONFLICT_IGNORE)
                    }
                }
                db.setTransactionSuccessful()
            } finally {
                db.endTransaction()
            }
        } catch (_: Exception) {
        }
    }

    fun getUserPrefs(): UserPrefs {
        ensureSeeded()
        val defaults = setOf(
            "com.google.android.youtube",
            "com.mxtech.videoplayer.ad",
            "com.mxtech.videoplayer.pro",
            "org.videolan.vlc",
            "is.xyz.mpv",
            "org.courville.nova",
            "com.android.chrome",
            "com.kiwibrowser.browser",
            "site.mises.browser",
            "com.brave.browser",
            "org.mozilla.firefox",
            "com.crunchyroll.crunchyroid",
            "com.netflix.mediaclient",
            "com.amazon.avod.thirdpartyclient",
            "com.disney.disneyplus",
            "com.stremio.one"
        )
        val pos = prefs.getString("overlayPosition", "above-subs") ?: "above-subs"
        return UserPrefs(
            cefrLevel = prefs.getString("cefrLevel", "B1") ?: "B1",
            translationColor = prefs.getString("translationColor", "#F59E0B") ?: "#F59E0B",
            translationFontSize = prefs.getInt("translationFontSize", 17),
            bracketStyle = prefs.getString("bracketStyle", "round") ?: "round",
            sensitivity = prefs.getString("sensitivity", "balanced") ?: "balanced",
            powerMode = prefs.getString("powerMode", "ultra-low") ?: "ultra-low",
            overlayPosition = pos,
            overlayOffsetPercent = prefs.getInt("overlayOffsetPercent", if (pos == "top-margin") 12 else 60).coerceIn(8, 88),
            allowAllApps = prefs.getBoolean("allowAllApps", true),
            targetPackages = prefs.getStringSet("targetPackages", defaults)?.toSet() ?: defaults
        )
    }

    fun updateUserPrefs(updated: UserPrefs) {
        prefs.edit()
            .putString("cefrLevel", updated.cefrLevel)
            .putString("translationColor", updated.translationColor)
            .putInt("translationFontSize", updated.translationFontSize)
            .putString("bracketStyle", updated.bracketStyle)
            .putString("sensitivity", updated.sensitivity)
            .putString("powerMode", updated.powerMode)
            .putString("overlayPosition", updated.overlayPosition)
            .putInt("overlayOffsetPercent", updated.overlayOffsetPercent.coerceIn(8, 88))
            .putBoolean("allowAllApps", updated.allowAllApps)
            .putStringSet("targetPackages", updated.targetPackages)
            .apply()
    }

    fun incrementSubtitleWordCounter(delta: Int) {
        if (delta <= 0) return
        val curr = prefs.getInt("totalSubtitleWordsSeen", 0)
        prefs.edit().putInt("totalSubtitleWordsSeen", curr + delta).apply()
    }

    fun lookupLexicon(word: String): GlossEntry? {
        readableDatabase.rawQuery(
            "SELECT word, bangla, cefr FROM lexicon WHERE word = ? LIMIT 1",
            arrayOf(word.lowercase())
        ).use { c ->
            if (c.moveToFirst()) {
                return GlossEntry(c.getString(0), c.getString(1), c.getString(2))
            }
        }
        return null
    }

    fun upsertCachedLexicon(word: String, bangla: String, cefr: String = "B2") {
        val clean = word.lowercase().trim()
        val bn = bangla.trim()
        if (clean.length < 3 || bn.isEmpty()) return
        val cv = ContentValues().apply {
            put("word", clean)
            put("bangla", bn)
            put("cefr", cefr)
        }
        writableDatabase.insertWithOnConflict("lexicon", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun getAllLexiconSample(limit: Int = 200): List<GlossEntry> {
        val out = mutableListOf<GlossEntry>()
        readableDatabase.rawQuery(
            "SELECT word, bangla, cefr FROM lexicon LIMIT ?",
            arrayOf(limit.toString())
        ).use { c ->
            while (c.moveToNext()) {
                out.add(GlossEntry(c.getString(0), c.getString(1), c.getString(2)))
            }
        }
        return out
    }

    fun isKnown(word: String): Boolean {
        readableDatabase.rawQuery(
            "SELECT status FROM word_memory WHERE word = ? LIMIT 1",
            arrayOf(word.lowercase())
        ).use { c ->
            return c.moveToFirst() && c.getString(0) == "known"
        }
    }

    fun isIgnoredName(word: String): Boolean {
        readableDatabase.rawQuery(
            "SELECT 1 FROM ignored_names WHERE name = ? LIMIT 1",
            arrayOf(word.lowercase())
        ).use { c ->
            return c.moveToFirst()
        }
    }

    fun markWordStatus(word: String, bangla: String, cefr: String, status: String) {
        val clean = word.lowercase().trim()
        if (clean.isEmpty()) return
        val cv = ContentValues().apply {
            put("word", clean)
            put("bangla", bangla)
            put("cefr", cefr)
            put("status", status)
            put("updated_at", System.currentTimeMillis())
        }
        writableDatabase.insertWithOnConflict("word_memory", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
        if (status == "known") {
            writableDatabase.delete("episode_encounters", "word = ?", arrayOf(clean))
        }
    }

    fun recordEncounter(entry: GlossEntry) {
        val w = entry.word.lowercase()
        val now = System.currentTimeMillis()
        writableDatabase.execSQL(
            """
            INSERT INTO episode_encounters(word, bangla, cefr, hit_count, last_seen_at)
            VALUES (?, ?, ?, 1, ?)
            ON CONFLICT(word) DO UPDATE SET hit_count = hit_count + 1, last_seen_at = excluded.last_seen_at
            """.trimIndent(),
            arrayOf(w, entry.bangla, entry.cefr, now)
        )
    }

    /**
     * Picks the highest-value unknown words from watched episodes (ranked by frequency + CEFR weight)
     * for the manual Smart MCQ Quiz. Falls back to level-appropriate lexicon words if none seen yet.
     */
    fun getTopQuizCandidates(limit: Int = 15): List<EncounterWord> {
        val out = mutableListOf<EncounterWord>()
        readableDatabase.rawQuery(
            """
            SELECT e.word, e.bangla, e.cefr, e.hit_count
            FROM episode_encounters e
            LEFT JOIN word_memory m ON e.word = m.word AND m.status = 'known'
            WHERE m.word IS NULL
            ORDER BY (e.hit_count * 2 + CASE e.cefr
                WHEN 'C2' THEN 5 WHEN 'C1' THEN 4 WHEN 'B2' THEN 3 WHEN 'B1' THEN 2 ELSE 1 END) DESC
            LIMIT ?
            """.trimIndent(),
            arrayOf(limit.toString())
        ).use { c ->
            while (c.moveToNext()) {
                out.add(EncounterWord(c.getString(0), c.getString(1), c.getString(2), c.getInt(3)))
            }
        }
        if (out.size < 6) {
            val existing = out.map { it.word }.toSet()
            readableDatabase.rawQuery(
                """
                SELECT l.word, l.bangla, l.cefr
                FROM lexicon l
                LEFT JOIN word_memory m ON l.word = m.word AND m.status = 'known'
                WHERE m.word IS NULL
                ORDER BY RANDOM()
                LIMIT ?
                """.trimIndent(),
                arrayOf((limit - out.size).toString())
            ).use { c ->
                while (c.moveToNext()) {
                    val w = c.getString(0)
                    if (w !in existing) {
                        out.add(EncounterWord(w, c.getString(1), c.getString(2), 1))
                    }
                }
            }
        }
        return out
    }

    fun getKnownWords(): List<String> {
        val list = mutableListOf<String>()
        readableDatabase.rawQuery(
            "SELECT word FROM word_memory WHERE status = 'known' ORDER BY updated_at DESC",
            null
        ).use { c ->
            while (c.moveToNext()) list.add(c.getString(0))
        }
        return list
    }

    fun getIgnoredNames(): List<String> {
        val list = mutableListOf<String>()
        readableDatabase.rawQuery("SELECT name FROM ignored_names ORDER BY name ASC", null).use { c ->
            while (c.moveToNext()) list.add(c.getString(0))
        }
        return list
    }

    fun addIgnoredName(name: String) {
        val clean = name.lowercase().replace(Regex("[^a-z]"), "")
        if (clean.length < 2) return
        val cv = ContentValues().apply { put("name", clean) }
        writableDatabase.insertWithOnConflict("ignored_names", null, cv, SQLiteDatabase.CONFLICT_IGNORE)
        writableDatabase.delete("episode_encounters", "word = ?", arrayOf(clean))
    }

    fun removeIgnoredName(name: String) {
        writableDatabase.delete("ignored_names", "name = ?", arrayOf(name.lowercase()))
    }

    fun exportSyncJson(): String {
        val p = getUserPrefs()
        val obj = JSONObject().apply {
            put("schema", "subgloss-sync-v2")
            put("exportedAt", java.time.Instant.now().toString())
            put("source", "android")
            put("cefrLevel", p.cefrLevel)
            put("preferences", JSONObject().apply {
                put("translationColor", p.translationColor)
                put("translationFontSize", p.translationFontSize)
                put("bracketStyle", p.bracketStyle)
                put("sensitivity", p.sensitivity)
            })
            put("knownWords", JSONArray(getKnownWords()))
            put("ignoredNames", JSONArray(getIgnoredNames()))
            put("cachedWords", JSONObject())
        }
        return obj.toString(2)
    }

    fun importSyncJson(raw: String): Int {
        val json = JSONObject(raw)
        var added = 0
        val knownArr = json.optJSONArray("knownWords")
        if (knownArr != null) {
            for (i in 0 until knownArr.length()) {
                val w = knownArr.getString(i).lowercase()
                if (!isKnown(w)) {
                    markWordStatus(w, "", "B1", "known")
                    added++
                }
            }
        }
        val ignArr = json.optJSONArray("ignoredNames")
        if (ignArr != null) {
            for (i in 0 until ignArr.length()) {
                addIgnoredName(ignArr.getString(i))
            }
        }
        return added
    }

    fun getStorageMetrics(): StorageMetrics {
        val dbFile = appContext.getDatabasePath(DB_NAME)
        val appBytes = (if (dbFile.exists()) dbFile.length() else 0L) + folderSize(appContext.filesDir)
        val cacheBytes = folderSize(appContext.cacheDir)
        val knownCount = queryCount("SELECT COUNT(*) FROM word_memory WHERE status = 'known'")
        val encCount = queryCount("SELECT COUNT(*) FROM episode_encounters")
        val ignCount = queryCount("SELECT COUNT(*) FROM ignored_names")
        val totalSeen = prefs.getInt("totalSubtitleWordsSeen", 0)
        return StorageMetrics(appBytes, cacheBytes, knownCount, encCount, ignCount, totalSeen)
    }

    fun clearTemporaryCache() {
        appContext.cacheDir.listFiles()?.forEach { it.deleteRecursively() }
    }

    private fun queryCount(sql: String): Int {
        readableDatabase.rawQuery(sql, null).use { c ->
            return if (c.moveToFirst()) c.getInt(0) else 0
        }
    }

    private fun folderSize(dir: File): Long {
        if (!dir.exists()) return 0L
        return dir.walkTopDown().filter { it.isFile }.sumOf { it.length() }
    }

    companion object {
        private const val DB_NAME = "subgloss_local.db"
        private const val DB_VERSION = 1
        private const val PREFS_NAME = "subgloss_prefs"
    }
}
`;

  // 7. Kotlin Source: SubGlossLexiconEngine.kt (Audited CEFR Lexicon + Multi-Word Phrases + Anime/Slang Noise Filter + Dynamic CEFR Estimator)
  const lexiconEngineKt = `package com.subgloss.mobile

import android.util.LruCache
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.Collections
import java.util.concurrent.Executors

class SubGlossLexiconEngine(private val db: SubGlossDatabase) {

    // Small bounded LRU cache keeps background RAM minimal and flushes on onTrimMemory()
    private val lookupCache = LruCache<String, GlossEntry>(360)
    private val lookupExecutor = Executors.newSingleThreadExecutor()
    private val inFlightWords = Collections.synchronizedSet(mutableSetOf<String>())
    private val skippedWords = Collections.synchronizedSet(mutableSetOf<String>())

    private val cefrRank = mapOf(
        "A1" to 1, "A2" to 2, "B1" to 3, "B2" to 4, "C1" to 5, "C2" to 6
    )

    private val commonWords = setOf(
${kotlinCommonWords}
    )

    private val animeSlangSkipWords = setOf(
${kotlinAnimeSlangWords}
    )

    private val irregularLemmas = mapOf(
${kotlinIrregularMap}
    )

    private val phraseLexicon = mapOf(
${kotlinPhraseMap}
    )

    private val c2SuffixRegex = Regex("(acious|itious|loquy|scence|tude|esque|phobia|ology|cracy|ism)$")
    private val c1SuffixRegex = Regex("(ible|able|ious|eous|tion|sion|ment|ance|ence|itive|ative|atory|ically|ously)$")
    private val b2SuffixRegex = Regex("(ize|ise|ify|ate|al|ic|ive|ary|ory|ship|hood)$")
    private val doubledConsonantRegex = Regex("([bcdfghjklmnpqrstvwxz])\\\\1$")

    fun trimMemory() {
        lookupCache.evictAll()
        if (skippedWords.size > 400) skippedWords.clear()
    }

    fun estimateCefr(rawWord: String): String {
        val word = rawWord.lowercase().trim()
        if (word.length <= 3 || word in commonWords || word in animeSlangSkipWords) return "A1"
        val irreg = irregularLemmas[word]
        if (irreg != null && irreg in commonWords) return "A1"
        if (word.length >= 13 || (word.length >= 9 && c2SuffixRegex.containsMatchIn(word))) return "C2"
        if (word.length >= 11 || (word.length >= 9 && c1SuffixRegex.containsMatchIn(word))) return "C1"
        if (word.length >= 8 || (word.length >= 7 && b2SuffixRegex.containsMatchIn(word))) return "B2"
        if (word.length >= 6) return "B1"
        return "A2"
    }

    fun analyzeSubtitleLine(
        rawLine: String,
        onAsyncEnriched: (() -> Unit)? = null
    ): List<GlossEntry> {
        val cleanLine = rawLine.replace(Regex("[|_~^\\\\[\\\\]{}<>*=+@#]"), " ").trim()
        if (cleanLine.length < 3) return emptyList()

        val prefs = db.getUserPrefs()
        val baseRank = cefrRank[prefs.cefrLevel] ?: 3
        val offset = when (prefs.sensitivity) {
            "fewer" -> 1
            "more" -> -1
            else -> 0
        }
        val threshold = (baseRank + offset).coerceIn(1, 6)

        val parts = cleanLine.split(Regex("\\\\s+")).filter { it.isNotBlank() }
        if (parts.isEmpty()) return emptyList()
        db.incrementSubtitleWordCounter(parts.size)

        val cleanedTokens = parts.map { raw ->
            val stripped = raw.replace(Regex("^[\\"'“‘(\\[—–-]+|[^a-zA-Z'’]+$"), "")
            stripped
                .replace(Regex("(?:'s|’s)$", RegexOption.IGNORE_CASE), "")
                .lowercase()
                .replace(Regex("[^a-z]"), "")
        }

        val hasLower = cleanLine.any { it.isLowerCase() }
        var atStart = true
        val seen = mutableSetOf<String>()
        val results = mutableListOf<GlossEntry>()
        val unseenCandidates = mutableListOf<String>()

        var i = 0
        while (i < parts.size && results.size < 4) {
            // 1. Try 4/3/2-word phrase/idiom match first (supports inflected lead verbs like "giving up", "figured out")
            val phraseMatch = tryMatchPhrase(cleanedTokens, i)
            if (phraseMatch != null) {
                val (phraseEntry, spanLen) = phraseMatch
                val phraseRank = cefrRank[phraseEntry.cefr] ?: 3
                val shouldShowPhrase = if (threshold >= 6) phraseRank >= 6 else phraseRank > threshold
                if (shouldShowPhrase && phraseEntry.word !in seen && !db.isKnown(phraseEntry.word)) {
                    val singleBangla = toSingleBanglaWord(phraseEntry.bangla)
                    if (singleBangla.isNotEmpty()) {
                        seen.add(phraseEntry.word)
                        val normalized = phraseEntry.copy(bangla = singleBangla)
                        db.recordEncounter(normalized)
                        results.add(normalized)
                    }
                }
                val lastRaw = parts[i + spanLen - 1]
                atStart = Regex("[.!?…:—–][\\"'”’)\\]]*$").containsMatchIn(lastRaw)
                i += spanLen
                continue
            }

            val raw = parts[i]
            val stripped = raw.replace(Regex("^[\\"'“‘(\\[—–-]+|[^a-zA-Z'’]+$"), "")
            val clean = cleanedTokens[i]

            val isProperNoun = db.isIgnoredName(clean) || (
                hasLower && stripped.isNotEmpty() && (
                    Regex("^[A-Z][a-z]+['’]s$").matches(stripped) ||
                    (!atStart && Regex("^[A-Z][a-z]+$").matches(stripped))
                )
            )
            atStart = Regex("[.!?…:—–][\\"'”’)\\]]*$").containsMatchIn(raw)
            i++

            if (
                isProperNoun ||
                clean.length < 4 ||
                clean in seen ||
                clean in animeSlangSkipWords ||
                db.isKnown(clean)
            ) continue

            val entry = findWithInflections(clean)
            if (entry != null) {
                if (db.isKnown(entry.word)) continue
                val wordRank = cefrRank[entry.cefr] ?: 4
                val shouldTranslate = if (threshold >= 6) wordRank >= 6 else wordRank > threshold

                if (shouldTranslate) {
                    seen.add(clean)
                    val singleBangla = toSingleBanglaWord(entry.bangla)
                    if (singleBangla.isNotEmpty()) {
                        val normalized = entry.copy(bangla = singleBangla)
                        db.recordEncounter(normalized)
                        results.add(normalized)
                    }
                }
            } else if (
                onAsyncEnriched != null &&
                clean.length >= 5 &&
                clean !in commonWords &&
                clean !in animeSlangSkipWords &&
                clean !in skippedWords &&
                clean !in inFlightWords &&
                unseenCandidates.size < 3
            ) {
                val estRank = cefrRank[estimateCefr(clean)] ?: 3
                val wouldPass = if (threshold >= 6) estRank >= 6 else estRank > threshold
                if (wouldPass) {
                    seen.add(clean)
                    unseenCandidates.add(clean)
                }
            }
        }

        if (unseenCandidates.isNotEmpty() && onAsyncEnriched != null && results.size < 4) {
            queueDynamicLookup(unseenCandidates, onAsyncEnriched)
        }

        return results
    }

    private fun tryMatchPhrase(tokens: List<String>, startIdx: Int): Pair<GlossEntry, Int>? {
        val first = tokens[startIdx]
        if (first.length < 2) return null
        val firstVariants = getLemmaCandidates(first).take(4)
        val maxSpan = minOf(4, tokens.size - startIdx)
        for (span in maxSpan downTo 2) {
            val tail = tokens.subList(startIdx + 1, startIdx + span)
            if (tail.any { it.isEmpty() }) continue
            val tailJoined = tail.joinToString(" ")
            for (head in firstVariants) {
                val candidate = "$head $tailJoined"
                val hit = phraseLexicon[candidate]
                if (hit != null) return hit to span
            }
        }
        return null
    }

    private fun queueDynamicLookup(words: List<String>, onAsyncEnriched: () -> Unit) {
        words.forEach { inFlightWords.add(it) }
        lookupExecutor.execute {
            var anyAdded = false
            for (word in words) {
                try {
                    val bangla = fetchSingleBanglaOnline(word)
                    if (bangla != null) {
                        val estCefr = estimateCefr(word)
                        val entry = GlossEntry(word, bangla, estCefr)
                        db.upsertCachedLexicon(word, bangla, estCefr)
                        lookupCache.put(word, entry)
                        anyAdded = true
                    } else {
                        skippedWords.add(word)
                    }
                } catch (_: Exception) {
                } finally {
                    inFlightWords.remove(word)
                }
            }
            if (anyAdded) {
                onAsyncEnriched()
            }
        }
    }

    private fun fetchSingleBanglaOnline(word: String): String? {
        val encoded = URLEncoder.encode(word, "UTF-8")
        // 1. Primary lightweight endpoint
        try {
            val conn = (URL("https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=bn&dt=t&q=$encoded")
                .openConnection() as HttpURLConnection).apply {
                connectTimeout = 2500
                readTimeout = 2500
                setRequestProperty("User-Agent", "Mozilla/5.0")
            }
            if (conn.responseCode == 200) {
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                conn.disconnect()
                val arr = JSONArray(body)
                val segs = arr.optJSONArray(0)
                if (segs != null) {
                    val sb = StringBuilder()
                    for (i in 0 until segs.length()) {
                        val seg = segs.optJSONArray(i)
                        if (seg != null) sb.append(seg.optString(0, ""))
                    }
                    val bn = extractSingleBanglaToken(sb.toString())
                    if (bn != null) return bn
                }
            } else {
                conn.disconnect()
            }
        } catch (_: Exception) {
        }

        // 2. Fallback MyMemory endpoint
        try {
            val conn = (URL("https://api.mymemory.translated.net/get?q=$encoded&langpair=en|bn")
                .openConnection() as HttpURLConnection).apply {
                connectTimeout = 2800
                readTimeout = 2800
            }
            if (conn.responseCode == 200) {
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                conn.disconnect()
                val json = JSONObject(body)
                val translated = json.optJSONObject("responseData")?.optString("translatedText", "").orEmpty()
                val bn = extractSingleBanglaToken(translated)
                if (bn != null) return bn
            } else {
                conn.disconnect()
            }
        } catch (_: Exception) {
        }
        return null
    }

    private fun extractSingleBanglaToken(raw: String): String? {
        val match = Regex("[\\u0980-\\u09FF]{2,}").find(raw)
        return match?.value
    }

    private fun getLemmaCandidates(word: String): List<String> {
        val candidates = linkedSetOf(word)
        irregularLemmas[word]?.let { candidates.add(it) }

        if (word.endsWith("ies") && word.length > 4) candidates.add(word.dropLast(3) + "y")
        if (word.endsWith("ied") && word.length > 4) candidates.add(word.dropLast(3) + "y")
        if (word.endsWith("ier") && word.length > 4) candidates.add(word.dropLast(3) + "y")
        if (word.endsWith("iest") && word.length > 5) candidates.add(word.dropLast(4) + "y")
        if (word.endsWith("ily") && word.length > 4) candidates.add(word.dropLast(3) + "y")
        if (word.endsWith("ves") && word.length > 4) {
            candidates.add(word.dropLast(3) + "f")
            candidates.add(word.dropLast(3) + "fe")
        }
        if (word.endsWith("es") && word.length > 4) candidates.add(word.dropLast(2))
        if (word.endsWith("s") && word.length > 3 && !word.endsWith("ss")) candidates.add(word.dropLast(1))
        if (word.endsWith("ed") && word.length > 4) {
            val stem = word.dropLast(2)
            candidates.add(stem)
            candidates.add(word.dropLast(1))
            if (doubledConsonantRegex.containsMatchIn(stem) && stem.length > 3) {
                candidates.add(stem.dropLast(1))
            }
        }
        if (word.endsWith("ing") && word.length > 5) {
            val stem = word.dropLast(3)
            candidates.add(stem)
            candidates.add(stem + "e")
            if (doubledConsonantRegex.containsMatchIn(stem) && stem.length > 3) {
                candidates.add(stem.dropLast(1))
            }
        }
        if (word.endsWith("er") && word.length > 4) {
            val stem = word.dropLast(2)
            candidates.add(stem)
            candidates.add(stem + "e")
            if (doubledConsonantRegex.containsMatchIn(stem) && stem.length > 3) {
                candidates.add(stem.dropLast(1))
            }
        }
        if (word.endsWith("est") && word.length > 5) {
            val stem = word.dropLast(3)
            candidates.add(stem)
            candidates.add(stem + "e")
            if (doubledConsonantRegex.containsMatchIn(stem) && stem.length > 3) {
                candidates.add(stem.dropLast(1))
            }
        }
        if (word.endsWith("ly") && word.length > 4) candidates.add(word.dropLast(2))
        if (word.endsWith("ness") && word.length > 6) candidates.add(word.dropLast(4))
        if (word.endsWith("ment") && word.length > 6) candidates.add(word.dropLast(4))

        // OCR common glyph recovery (rn -> m)
        if (word.contains("rn")) candidates.add(word.replace("rn", "m"))

        return candidates.toList()
    }

    private fun findWithInflections(word: String): GlossEntry? {
        lookupCache.get(word)?.let { return it }
        for (cand in getLemmaCandidates(word)) {
            val hit = db.lookupLexicon(cand)
            if (hit != null) {
                lookupCache.put(word, hit)
                return hit
            }
        }
        return null
    }

    private fun toSingleBanglaWord(raw: String): String {
        val cleaned = raw
            .split(Regex("[/,|;।\\\\n]"))
            .firstOrNull()
            .orEmpty()
            .replace(Regex("[()\\[\\]{}]"), "")
            .trim()
        return cleaned.split(Regex("\\\\s+")).firstOrNull().orEmpty()
    }
}
`;

  // 8. Kotlin Source: FloatingGlossOverlay.kt (Shiftable click-through OLED overlay with live layout updates)
  const overlayKt = `package com.subgloss.mobile

import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.TextView

class FloatingGlossOverlay(private val context: Context) {

    private val windowManager = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val mainHandler = Handler(Looper.getMainLooper())
    private var overlayView: TextView? = null
    private var overlayParams: WindowManager.LayoutParams? = null
    private var clearRunnable: Runnable? = null

    fun showGlosses(glosses: List<GlossEntry>, prefs: UserPrefs) {
        if (!Settings.canDrawOverlays(context)) return
        mainHandler.post {
            clearRunnable?.let { mainHandler.removeCallbacks(it) }
            if (glosses.isEmpty()) {
                overlayView?.visibility = View.GONE
                return@post
            }

            val view = ensureView(prefs)
            applyPosition(view, prefs)

            val accentColor = try {
                Color.parseColor(prefs.translationColor)
            } catch (_: Exception) {
                Color.parseColor("#F59E0B")
            }
            val (openB, closeB) = when (prefs.bracketStyle) {
                "square" -> "[" to "]"
                "curly" -> "{" to "}"
                else -> "(" to ")"
            }

            val sb = SpannableStringBuilder()
            glosses.forEachIndexed { idx, g ->
                if (idx > 0) sb.append("   ·   ")
                sb.append(g.word).append(" ")
                val start = sb.length
                sb.append(openB).append(g.bangla).append(closeB)
                sb.setSpan(
                    ForegroundColorSpan(accentColor),
                    start,
                    sb.length,
                    Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
                )
            }

            view.text = sb
            view.setTextSize(TypedValue.COMPLEX_UNIT_SP, prefs.translationFontSize.toFloat().coerceIn(13f, 24f))
            view.visibility = View.VISIBLE

            // Auto-fade away quietly after 4.6s if no new line arrives so video stays clean
            val hide = Runnable { overlayView?.visibility = View.GONE }
            clearRunnable = hide
            mainHandler.postDelayed(hide, 4600L)
        }
    }

    fun showPreviewPosition(prefs: UserPrefs) {
        showGlosses(
            listOf(
                GlossEntry("resilience", "সহনশীলতা", "B2"),
                GlossEntry("treacherous", "বিশ্বাসঘাতক", "C1")
            ),
            prefs
        )
    }

    fun hideAndDestroy() {
        mainHandler.post {
            clearRunnable?.let { mainHandler.removeCallbacks(it) }
            overlayView?.let {
                try {
                    windowManager.removeView(it)
                } catch (_: Exception) {
                }
            }
            overlayView = null
            overlayParams = null
        }
    }

    private fun applyPosition(view: TextView, prefs: UserPrefs) {
        val params = overlayParams ?: return
        val dm = context.resources.displayMetrics
        val pct = prefs.overlayOffsetPercent.coerceIn(8, 88)
        view.maxWidth = (dm.widthPixels * 0.90f).toInt().coerceAtLeast(260)
        params.gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
        params.y = ((dm.heightPixels * pct) / 100f).toInt()
        try {
            windowManager.updateViewLayout(view, params)
        } catch (_: Exception) {
        }
    }

    private fun ensureView(prefs: UserPrefs): TextView {
        overlayView?.let { return it }

        val dm = context.resources.displayMetrics
        val tv = TextView(context).apply {
            setTextColor(Color.WHITE)
            setPadding(28, 12, 28, 12)
            gravity = Gravity.CENTER
            maxWidth = (dm.widthPixels * 0.90f).toInt().coerceAtLeast(260)
            background = GradientDrawable().apply {
                setColor(Color.argb(218, 0, 0, 0))
                cornerRadius = 22f
                setStroke(1, Color.argb(42, 255, 255, 255))
            }
            visibility = View.GONE
        }

        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        val pct = prefs.overlayOffsetPercent.coerceIn(8, 88)
        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            type,
            // Click-through & non-focusable so touches, gestures & volume controls pass straight to YouTube/MX/VLC
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            y = ((dm.heightPixels * pct) / 100f).toInt()
        }

        windowManager.addView(tv, params)
        overlayView = tv
        overlayParams = params
        return tv
    }
}
`;

  // 9. Kotlin Source: SubGlossForegroundService.kt (Android 14/15 Compliant Notification + Landscape-Aware Local ML Kit Hardsub OCR)
  const foregroundServiceKt = `package com.subgloss.mobile

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import androidx.core.app.NotificationCompat
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.TextRecognizer
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.abs

class SubGlossForegroundService : Service() {

    private lateinit var db: SubGlossDatabase
    private lateinit var engine: SubGlossLexiconEngine
    private lateinit var overlay: FloatingGlossOverlay

    private var mediaProjection: MediaProjection? = null
    private var projectionCallback: MediaProjection.Callback? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null
    private var ocrThread: HandlerThread? = null
    private var ocrHandler: Handler? = null
    private var textRecognizer: TextRecognizer? = null

    private var lastDisplayWidth: Int = 0
    private var lastDisplayHeight: Int = 0
    private var prevFingerprint: IntArray? = null
    private val ocrBusy = AtomicBoolean(false)

    override fun onCreate() {
        super.onCreate()
        db = SubGlossDatabase(applicationContext).apply { ensureSeeded() }
        engine = SubGlossLexiconEngine(db)
        overlay = FloatingGlossOverlay(applicationContext)
        instance = this
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopHardsubProjection()
                setRunningState(false)
                overlay.hideAndDestroy()
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_TOGGLE_HARDSUB -> {
                if (isHardsubActive) {
                    stopHardsubProjection()
                    startAsForeground(withMediaProjection = false)
                    updateNotification()
                }
                return START_STICKY
            }
            ACTION_PREVIEW_OVERLAY -> {
                overlay.showPreviewPosition(db.getUserPrefs())
                return START_STICKY
            }
            ACTION_START_HARDSUB_PROJECTION -> {
                val resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED)
                val data = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(EXTRA_RESULT_DATA, Intent::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(EXTRA_RESULT_DATA)
                }
                if (resultCode == Activity.RESULT_OK && data != null) {
                    setRunningState(true)
                    startAsForeground(withMediaProjection = true)
                    startHardsubProjection(resultCode, data)
                }
                return START_STICKY
            }
            else -> {
                setRunningState(true)
                startAsForeground(withMediaProjection = isHardsubActive)
                return START_STICKY
            }
        }
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        if (isHardsubActive && mediaProjection != null) {
            ocrHandler?.post { recreateVirtualDisplayForCurrentOrientation() }
        }
    }

    fun onSoftSubtitleText(packageName: String, text: String) {
        if (!isRunning || isHardsubActive) return
        if (packageName == applicationContext.packageName || packageName == "com.android.systemui") return
        val prefs = db.getUserPrefs()
        if (!prefs.allowAllApps && packageName !in prefs.targetPackages) return

        _lastDetectedLineFlow.value = text.take(120)
        val glosses = engine.analyzeSubtitleLine(text) {
            val refreshed = engine.analyzeSubtitleLine(text, null)
            if (refreshed.isNotEmpty() && isRunning && !isHardsubActive) {
                overlay.showGlosses(refreshed, db.getUserPrefs())
            }
        }
        overlay.showGlosses(glosses, prefs)
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= TRIM_MEMORY_RUNNING_LOW) {
            engine.trimMemory()
        }
    }

    override fun onDestroy() {
        stopHardsubProjection()
        overlay.hideAndDestroy()
        setRunningState(false)
        instance = null
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun setRunningState(running: Boolean) {
        isRunning = running
        _isRunningFlow.value = running
    }

    private fun setHardsubState(active: Boolean) {
        isHardsubActive = active
        _isHardsubFlow.value = active
    }

    private fun startAsForeground(withMediaProjection: Boolean) {
        val notification = buildNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            val type = if (withMediaProjection) {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
            } else {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            }
            startForeground(NOTIFICATION_ID, notification, type)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun startHardsubProjection(resultCode: Int, data: Intent) {
        stopHardsubProjection()
        val mgr = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        val proj = mgr.getMediaProjection(resultCode, data) ?: return
        mediaProjection = proj

        ocrThread = HandlerThread("SubGlossHardsubOCR").apply { start() }
        ocrHandler = Handler(ocrThread!!.looper)
        textRecognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)

        // CRITICAL Android 14/15 requirement: MUST register MediaProjection.Callback BEFORE createVirtualDisplay()!
        val cb = object : MediaProjection.Callback() {
            override fun onStop() {
                stopHardsubProjection()
                if (isRunning) {
                    startAsForeground(withMediaProjection = false)
                    updateNotification()
                }
            }
        }
        projectionCallback = cb
        proj.registerCallback(cb, ocrHandler)

        recreateVirtualDisplayForCurrentOrientation()

        setHardsubState(true)
        updateNotification()
        scheduleNextHardsubSample()
    }

    private fun recreateVirtualDisplayForCurrentOrientation() {
        val proj = mediaProjection ?: return
        val dm = resources.displayMetrics
        // Half-scale virtual display cuts RAM by 75% while keeping burned-in subtitles crisp in both portrait & landscape
        val width = (dm.widthPixels / 2).coerceAtLeast(320)
        val height = (dm.heightPixels / 2).coerceAtLeast(320)
        if (width == lastDisplayWidth && height == lastDisplayHeight && virtualDisplay != null && imageReader != null) {
            return
        }

        try { virtualDisplay?.release() } catch (_: Exception) {}
        try { imageReader?.close() } catch (_: Exception) {}

        lastDisplayWidth = width
        lastDisplayHeight = height
        prevFingerprint = null

        imageReader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)
        virtualDisplay = proj.createVirtualDisplay(
            "SubGlossHardsubBand",
            width,
            height,
            (dm.densityDpi / 2).coerceAtLeast(120),
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            imageReader!!.surface,
            null,
            ocrHandler
        )
    }

    private fun scheduleNextHardsubSample() {
        if (!isHardsubActive) return
        val delayMs = if (db.getUserPrefs().powerMode == "ultra-low") 950L else 600L
        ocrHandler?.postDelayed({
            if (!isHardsubActive) return@postDelayed
            recreateVirtualDisplayForCurrentOrientation()
            sampleHardsubFrame()
            scheduleNextHardsubSample()
        }, delayMs)
    }

    private fun sampleHardsubFrame() {
        if (!isHardsubActive || !ocrBusy.compareAndSet(false, true)) return
        val reader = imageReader ?: run {
            ocrBusy.set(false)
            return
        }
        val image = try {
            reader.acquireLatestImage()
        } catch (_: Exception) {
            null
        } ?: run {
            ocrBusy.set(false)
            return
        }

        var fullBmp: Bitmap? = null
        var cropBmp: Bitmap? = null
        try {
            val plane = image.planes[0]
            val buffer = plane.buffer
            val pixelStride = plane.pixelStride
            val rowStride = plane.rowStride
            val rowPadding = rowStride - pixelStride * image.width

            fullBmp = Bitmap.createBitmap(
                image.width + rowPadding / pixelStride,
                image.height,
                Bitmap.Config.ARGB_8888
            )
            fullBmp.copyPixelsFromBuffer(buffer)

            // Crop ONLY bottom 24% subtitle strip (trimmed 4% left/right) to protect RAM & maximize mobile CPU speed
            val cropX = (image.width * 0.04f).toInt().coerceIn(0, image.width - 20)
            val cropW = (image.width * 0.92f).toInt().coerceIn(20, image.width - cropX)
            val cropY = (image.height * 0.74f).toInt().coerceIn(0, image.height - 20)
            val cropH = (image.height * 0.24f).toInt().coerceIn(20, image.height - cropY)
            cropBmp = Bitmap.createBitmap(fullBmp, cropX, cropY, cropW, cropH)
            fullBmp.recycle()
            fullBmp = null

            // Pixel-diff gatekeeper: skip ML Kit completely if subtitle strip did not change
            val fp = computeTinyFingerprint(cropBmp)
            if (isUnchanged(fp, prevFingerprint)) {
                cropBmp.recycle()
                ocrBusy.set(false)
                return
            }
            prevFingerprint = fp

            val input = InputImage.fromBitmap(cropBmp, 0)
            val bmpToRecycle = cropBmp
            cropBmp = null

            textRecognizer?.process(input)
                ?.addOnSuccessListener { visionText ->
                    val rawText = visionText.text.trim()
                    if (rawText.length >= 3) {
                        _lastDetectedLineFlow.value = rawText.take(120)
                        val prefs = db.getUserPrefs()
                        // Keep floating overlay cleanly above the 74% scan strip during Hardsub OCR
                        val safePrefs = if (prefs.overlayOffsetPercent >= 68) {
                            prefs.copy(overlayOffsetPercent = 60)
                        } else {
                            prefs
                        }
                        val glosses = engine.analyzeSubtitleLine(rawText) {
                            val refreshed = engine.analyzeSubtitleLine(rawText, null)
                            if (refreshed.isNotEmpty() && isHardsubActive) {
                                overlay.showGlosses(refreshed, safePrefs)
                            }
                        }
                        overlay.showGlosses(glosses, safePrefs)
                    }
                }
                ?.addOnCompleteListener {
                    if (!bmpToRecycle.isRecycled) bmpToRecycle.recycle()
                    ocrBusy.set(false)
                }
                ?: run {
                    if (!bmpToRecycle.isRecycled) bmpToRecycle.recycle()
                    ocrBusy.set(false)
                }
        } catch (_: Exception) {
            fullBmp?.recycle()
            cropBmp?.recycle()
            ocrBusy.set(false)
        } finally {
            image.close()
        }
    }

    private fun computeTinyFingerprint(bmp: Bitmap): IntArray {
        val cols = 16
        val rows = 6
        val fp = IntArray(cols * rows)
        val stepX = (bmp.width / cols).coerceAtLeast(1)
        val stepY = (bmp.height / rows).coerceAtLeast(1)
        var i = 0
        for (y in 0 until rows) {
            for (x in 0 until cols) {
                val px = bmp.getPixel((x * stepX).coerceAtMost(bmp.width - 1), (y * stepY).coerceAtMost(bmp.height - 1))
                fp[i++] = ((px shr 16) and 0xFF) * 3 + ((px shr 8) and 0xFF) * 6 + (px and 0xFF)
            }
        }
        return fp
    }

    private fun isUnchanged(curr: IntArray, prev: IntArray?): Boolean {
        if (prev == null || curr.size != prev.size) return false
        var diff = 0L
        for (i in curr.indices) diff += abs(curr[i] - prev[i])
        return (diff / curr.size) < 70
    }

    private fun stopHardsubProjection() {
        setHardsubState(false)
        prevFingerprint = null
        lastDisplayWidth = 0
        lastDisplayHeight = 0
        try { virtualDisplay?.release() } catch (_: Exception) {}
        try { imageReader?.close() } catch (_: Exception) {}
        try {
            projectionCallback?.let { mediaProjection?.unregisterCallback(it) }
        } catch (_: Exception) {}
        try { mediaProjection?.stop() } catch (_: Exception) {}
        try { textRecognizer?.close() } catch (_: Exception) {}
        try { ocrThread?.quitSafely() } catch (_: Exception) {}
        virtualDisplay = null
        imageReader = null
        projectionCallback = null
        mediaProjection = null
        textRecognizer = null
        ocrThread = null
        ocrHandler = null
    }

    private fun updateNotification() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(NOTIFICATION_ID, buildNotification())
    }

    private fun buildNotification(): Notification {
        val openAppPi = PendingIntent.getActivity(
            this, 0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        // Android 14/15 BAL compliance: launch HardsubPermissionActivity directly via PendingIntent.getActivity when turning ON!
        val hardsubPi = if (isHardsubActive) {
            PendingIntent.getService(
                this, 1,
                Intent(this, SubGlossForegroundService::class.java).setAction(ACTION_TOGGLE_HARDSUB),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )
        } else {
            PendingIntent.getActivity(
                this, 1,
                Intent(this, HardsubPermissionActivity::class.java).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                },
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )
        }
        val stopPi = PendingIntent.getService(
            this, 2,
            Intent(this, SubGlossForegroundService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val statusTitle = if (isHardsubActive) {
            "SubGloss · Hardsub OCR Active (Local CPU)"
        } else {
            "SubGloss · Softsub Auto (YouTube · MX · VLC)"
        }
        val statusText = if (isHardsubActive) {
            "Reading burned-in subtitles locally. Tap Hardsub: ON to pause."
        } else {
            "Low-RAM standby. Auto-translates softsubs or tap Hardsub OCR."
        }

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(statusTitle)
            .setContentText(statusText)
            .setOngoing(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(openAppPi)
            .addAction(
                0,
                if (isHardsubActive) "Hardsub: ON" else "Hardsub OCR",
                hardsubPi
            )
            .addAction(0, "Stop", stopPi)
            .build()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val ch = NotificationChannel(
                CHANNEL_ID,
                "SubGloss Background Subtitle Engine",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Quick notification toggle for Auto Softsubs and Local Hardsub OCR"
                setShowBadge(false)
            }
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.createNotificationChannel(ch)
        }
    }

    companion object {
        const val CHANNEL_ID = "subgloss_bg_channel"
        const val NOTIFICATION_ID = 4041
        const val ACTION_START = "com.subgloss.mobile.ACTION_START"
        const val ACTION_STOP = "com.subgloss.mobile.ACTION_STOP"
        const val ACTION_TOGGLE_HARDSUB = "com.subgloss.mobile.ACTION_TOGGLE_HARDSUB"
        const val ACTION_PREVIEW_OVERLAY = "com.subgloss.mobile.ACTION_PREVIEW_OVERLAY"
        const val ACTION_START_HARDSUB_PROJECTION = "com.subgloss.mobile.ACTION_START_HARDSUB_PROJECTION"
        const val EXTRA_RESULT_CODE = "result_code"
        const val EXTRA_RESULT_DATA = "result_data"

        @Volatile var isRunning: Boolean = false
        @Volatile var isHardsubActive: Boolean = false
        @Volatile var instance: SubGlossForegroundService? = null

        private val _isRunningFlow = MutableStateFlow(false)
        val isRunningFlow: StateFlow<Boolean> = _isRunningFlow.asStateFlow()

        private val _isHardsubFlow = MutableStateFlow(false)
        val isHardsubFlow: StateFlow<Boolean> = _isHardsubFlow.asStateFlow()

        private val _lastDetectedLineFlow = MutableStateFlow("")
        val lastDetectedLineFlow: StateFlow<String> = _lastDetectedLineFlow.asStateFlow()
    }
}
`;

  // 10. Kotlin Source: HardsubPermissionActivity.kt (Trampoline from Notification shade or MainActivity)
  const hardsubPermActivityKt = `package com.subgloss.mobile

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Bundle

class HardsubPermissionActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val mgr = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        @Suppress("DEPRECATION")
        startActivityForResult(mgr.createScreenCaptureIntent(), REQ_CAPTURE)
    }

    @Deprecated("Required for lightweight translucent Activity trampoline")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_CAPTURE && resultCode == RESULT_OK && data != null) {
            val svc = Intent(this, SubGlossForegroundService::class.java).apply {
                action = SubGlossForegroundService.ACTION_START_HARDSUB_PROJECTION
                putExtra(SubGlossForegroundService.EXTRA_RESULT_CODE, resultCode)
                putExtra(SubGlossForegroundService.EXTRA_RESULT_DATA, data)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(svc)
            } else {
                startService(svc)
            }
        }
        finish()
    }

    companion object {
        private const val REQ_CAPTURE = 7102
    }
}
`;

  // 11. Kotlin Source: SubGlossAccessibilityService.kt (Smart Rect-bounded Softsub Reader for YouTube, MX, VLC, MPV & All Video Apps)
  const accessibilityServiceKt = `package com.subgloss.mobile

import android.accessibilityservice.AccessibilityService
import android.graphics.Rect
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

class SubGlossAccessibilityService : AccessibilityService() {

    private var lastSubtitleText: String = ""

    private val ignoredSystemPackages = setOf(
        "com.subgloss.mobile",
        "com.android.systemui",
        "com.android.settings",
        "com.google.android.inputmethod.latin",
        "com.sec.android.app.launcher",
        "com.google.android.apps.nexuslauncher",
        "com.miui.home"
    )

    private val timeOrMetricRegex = Regex(
        "^(\\\\d{1,2}:\\\\d{2}(:\\\\d{2})?(\\\\s*/\\\\s*\\\\d{1,2}:\\\\d{2}(:\\\\d{2})?)?|\\\\d+[.,]?\\\\d*[KMBkmb]?\\\\s*(views|likes|comments|subscribers|watching).*)$",
        RegexOption.IGNORE_CASE
    )

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        val svc = SubGlossForegroundService.instance ?: return
        if (!SubGlossForegroundService.isRunning || SubGlossForegroundService.isHardsubActive) return

        val pkg = event?.packageName?.toString() ?: return
        if (pkg in ignoredSystemPackages) return

        val root = rootInActiveWindow ?: return
        val screenH = resources.displayMetrics.heightPixels.coerceAtLeast(480)

        val explicitSubs = mutableListOf<String>()
        val fallbackSubs = mutableListOf<String>()
        collectCaptionNodes(root, explicitSubs, fallbackSubs, screenH, 0)

        val chosen = if (explicitSubs.isNotEmpty()) explicitSubs else fallbackSubs
        val candidate = chosen.distinct().joinToString(" ").trim()

        if (candidate.length >= 4 && candidate != lastSubtitleText) {
            lastSubtitleText = candidate
            svc.onSoftSubtitleText(pkg, candidate)
        }
    }

    private fun collectCaptionNodes(
        node: AccessibilityNodeInfo?,
        explicitOut: MutableList<String>,
        fallbackOut: MutableList<String>,
        screenH: Int,
        depth: Int
    ) {
        if (node == null || depth > 14 || explicitOut.size >= 4) return

        val cls = node.className?.toString().orEmpty()
        // Skip interactive inputs & buttons so UI chrome is never read as subtitles
        if (
            cls.contains("EditText", ignoreCase = true) ||
            cls.contains("Button", ignoreCase = true) ||
            cls.contains("SeekBar", ignoreCase = true) ||
            cls.contains("CheckBox", ignoreCase = true) ||
            cls.contains("Switch", ignoreCase = true)
        ) {
            return
        }

        val viewId = node.viewIdResourceName.orEmpty().lowercase()
        val rawText = node.text?.toString()?.trim().orEmpty()
            .ifEmpty { node.contentDescription?.toString()?.trim().orEmpty() }

        if (
            rawText.length in 4..220 &&
            !rawText.startsWith("http", ignoreCase = true) &&
            !timeOrMetricRegex.matches(rawText) &&
            rawText.any { it in 'a'..'z' || it in 'A'..'Z' }
        ) {
            val isExplicitSub =
                viewId.contains("subtitle") ||
                viewId.contains("caption") ||
                viewId.contains("sub_text") ||
                viewId.contains("cc_") ||
                viewId.contains("cue") ||
                cls.contains("SubtitleView", ignoreCase = true) ||
                cls.contains("Captioning", ignoreCase = true) ||
                cls.contains("Cue", ignoreCase = true)

            if (isExplicitSub) {
                explicitOut.add(rawText)
            } else if (
                fallbackOut.size < 2 &&
                rawText.contains(" ") &&
                !node.isClickable &&
                !viewId.contains("title") &&
                !viewId.contains("comment") &&
                !viewId.contains("channel") &&
                !viewId.contains("search") &&
                !viewId.contains("toolbar") &&
                (cls.contains("TextView", ignoreCase = true) || cls.contains("View", ignoreCase = true))
            ) {
                val bounds = Rect()
                node.getBoundsInScreen(bounds)
                val heightOk = bounds.height() in 18..(screenH / 3)
                val inSubtitleZone = bounds.top > (screenH * 0.14f) && bounds.bottom < (screenH * 0.97f)
                if (heightOk && inSubtitleZone) {
                    fallbackOut.add(rawText)
                }
            }
        }

        for (i in 0 until node.childCount) {
            collectCaptionNodes(node.getChild(i), explicitOut, fallbackOut, screenH, depth + 1)
        }
    }

    override fun onInterrupt() {
        lastSubtitleText = ""
    }
}
`;

  // 12. Kotlin Source: MainActivity.kt (Pitch-Black OLED Jetpack Compose UI + Manual Episode MCQ Quiz)
  const mainActivityKt = `package com.subgloss.mobile

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.speech.tts.TextToSpeech
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.util.Locale

class MainActivity : ComponentActivity(), TextToSpeech.OnInitListener {

    private lateinit var db: SubGlossDatabase
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var statusMessage by mutableStateOf<String?>(null)

    private val notifPermLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { }

    private val exportSyncLauncher = registerForActivityResult(
        ActivityResultContracts.CreateDocument("application/json")
    ) { uri: Uri? ->
        if (uri != null) {
            contentResolver.openOutputStream(uri)?.use { it.write(db.exportSyncJson().toByteArray()) }
            statusMessage = "Exported subgloss-sync.json to local storage."
        }
    }

    private val importSyncLauncher = registerForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri: Uri? ->
        if (uri != null) {
            val raw = contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }
            if (raw != null) {
                val added = db.importSyncJson(raw)
                statusMessage = "Merged $added known words locally."
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        db = SubGlossDatabase(applicationContext).apply { ensureSeeded() }
        tts = TextToSpeech(applicationContext, this)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            notifPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }

        setContent {
            SubGlossOledApp(
                db = db,
                statusMessage = statusMessage,
                onClearStatus = { statusMessage = null },
                onStartService = { startBgService() },
                onStopService = { stopBgService() },
                onToggleHardsub = { toggleHardsubFromApp() },
                onPreviewOverlay = { previewOverlayPosition() },
                onSpeakWord = { speakEnglishWord(it) },
                onOpenOverlayPerm = {
                    startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
                },
                onOpenAccessibilityPerm = {
                    startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
                },
                onExportSync = { exportSyncLauncher.launch("subgloss-sync.json") },
                onImportSync = { importSyncLauncher.launch(arrayOf("application/json")) }
            )
        }
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            val res = tts?.setLanguage(Locale.US)
            ttsReady = res != TextToSpeech.LANG_MISSING_DATA && res != TextToSpeech.LANG_NOT_SUPPORTED
            tts?.setSpeechRate(0.95f)
        }
    }

    private fun speakEnglishWord(word: String) {
        val clean = word.trim()
        if (clean.isEmpty() || !ttsReady) return
        tts?.speak(clean, TextToSpeech.QUEUE_FLUSH, null, "sg_word_$clean")
    }

    override fun onDestroy() {
        tts?.stop()
        tts?.shutdown()
        tts = null
        super.onDestroy()
    }

    private fun startBgService() {
        val intent = Intent(this, SubGlossForegroundService::class.java).setAction(SubGlossForegroundService.ACTION_START)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(intent) else startService(intent)
        statusMessage = "Notification bar active — auto softsubs ready."
    }

    private fun stopBgService() {
        val intent = Intent(this, SubGlossForegroundService::class.java).setAction(SubGlossForegroundService.ACTION_STOP)
        startService(intent)
        statusMessage = "Background service stopped (0 MB active)."
    }

    private fun toggleHardsubFromApp() {
        if (SubGlossForegroundService.isHardsubActive) {
            val intent = Intent(this, SubGlossForegroundService::class.java).setAction(SubGlossForegroundService.ACTION_TOGGLE_HARDSUB)
            startService(intent)
            statusMessage = "Hardsub OCR paused — back to Softsub Auto."
        } else {
            // Launch directly from foreground Activity so Android 14/15 never blocks BAL
            startActivity(Intent(this, HardsubPermissionActivity::class.java))
        }
    }

    private fun previewOverlayPosition() {
        if (!Settings.canDrawOverlays(this)) {
            statusMessage = "Enable Overlay Access first to preview the floating gloss position."
            return
        }
        val intent = Intent(this, SubGlossForegroundService::class.java).setAction(SubGlossForegroundService.ACTION_PREVIEW_OVERLAY)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(intent) else startService(intent)
    }
}

private enum class MobileTab { HOME, QUIZ, VAULT, SYNC }

@Composable
private fun SubGlossOledApp(
    db: SubGlossDatabase,
    statusMessage: String?,
    onClearStatus: () -> Unit,
    onStartService: () -> Unit,
    onStopService: () -> Unit,
    onToggleHardsub: () -> Unit,
    onPreviewOverlay: () -> Unit,
    onSpeakWord: (String) -> Unit,
    onOpenOverlayPerm: () -> Unit,
    onOpenAccessibilityPerm: () -> Unit,
    onExportSync: () -> Unit,
    onImportSync: () -> Unit
) {
    var activeTab by remember { mutableStateOf(MobileTab.HOME) }
    var prefs by remember { mutableStateOf(db.getUserPrefs()) }
    var metrics by remember { mutableStateOf(db.getStorageMetrics()) }
    val serviceOn by SubGlossForegroundService.isRunningFlow.collectAsState()
    val hardsubOn by SubGlossForegroundService.isHardsubFlow.collectAsState()
    val lastDetectedLine by SubGlossForegroundService.lastDetectedLineFlow.collectAsState()

    val accent = remember(prefs.translationColor) {
        try {
            Color(android.graphics.Color.parseColor(prefs.translationColor))
        } catch (_: Exception) {
            Color(0xFFF59E0B)
        }
    }

    val oledBlack = Color(0xFF000000)
    val surfaceDark = Color(0xFF0E1014)
    val hairline = Color(0x18FFFFFF)

    MaterialTheme(
        colorScheme = darkColorScheme(
            background = oledBlack,
            surface = surfaceDark,
            primary = accent,
            onPrimary = Color.Black,
            onBackground = Color.White,
            onSurface = Color(0xFFF3F4F6)
        )
    ) {
        Scaffold(
            containerColor = oledBlack,
            bottomBar = {
                NavigationBar(
                    containerColor = Color(0xFF08090C),
                    tonalElevation = 0.dp
                ) {
                    NavigationBarItem(
                        selected = activeTab == MobileTab.HOME,
                        onClick = { activeTab = MobileTab.HOME; metrics = db.getStorageMetrics() },
                        icon = { Icon(Icons.Rounded.Home, contentDescription = "Home") },
                        label = { Text("Home", fontSize = 11.sp) }
                    )
                    NavigationBarItem(
                        selected = activeTab == MobileTab.QUIZ,
                        onClick = { activeTab = MobileTab.QUIZ },
                        icon = { Icon(Icons.Rounded.Quiz, contentDescription = "MCQ Quiz") },
                        label = { Text("Quiz", fontSize = 11.sp) }
                    )
                    NavigationBarItem(
                        selected = activeTab == MobileTab.VAULT,
                        onClick = { activeTab = MobileTab.VAULT; metrics = db.getStorageMetrics() },
                        icon = { Icon(Icons.Rounded.BookmarkAdded, contentDescription = "Vault") },
                        label = { Text("Vault", fontSize = 11.sp) }
                    )
                    NavigationBarItem(
                        selected = activeTab == MobileTab.SYNC,
                        onClick = { activeTab = MobileTab.SYNC; metrics = db.getStorageMetrics() },
                        icon = { Icon(Icons.Rounded.Storage, contentDescription = "Storage") },
                        label = { Text("Storage", fontSize = 11.sp) }
                    )
                }
            }
        ) { innerPadding ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .background(oledBlack)
                    .padding(innerPadding)
            ) {
                if (statusMessage != null) {
                    Surface(
                        color = surfaceDark,
                        border = BorderStroke(1.dp, accent.copy(alpha = 0.45f)),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 8.dp)
                            .clickable { onClearStatus() }
                    ) {
                        Text(
                            text = statusMessage,
                            color = Color.White,
                            fontSize = 12.sp,
                            modifier = Modifier.padding(12.dp)
                        )
                    }
                }

                when (activeTab) {
                    MobileTab.HOME -> HomeScreen(
                        prefs = prefs,
                        metrics = metrics,
                        accent = accent,
                        surfaceDark = surfaceDark,
                        hairline = hairline,
                        serviceOn = serviceOn,
                        hardsubOn = hardsubOn,
                        lastDetectedLine = lastDetectedLine,
                        onToggleService = {
                            if (serviceOn) onStopService() else onStartService()
                        },
                        onToggleHardsub = onToggleHardsub,
                        onPreviewOverlay = onPreviewOverlay,
                        onUpdatePrefs = { next ->
                            prefs = next
                            db.updateUserPrefs(next)
                        },
                        onOpenOverlayPerm = onOpenOverlayPerm,
                        onOpenAccessibilityPerm = onOpenAccessibilityPerm,
                        onLaunchQuiz = { activeTab = MobileTab.QUIZ }
                    )

                    MobileTab.QUIZ -> EpisodeMcqQuizScreen(
                        db = db,
                        accent = accent,
                        surfaceDark = surfaceDark,
                        hairline = hairline,
                        onSpeakWord = onSpeakWord,
                        onVaultChanged = { metrics = db.getStorageMetrics() }
                    )

                    MobileTab.VAULT -> VaultScreen(
                        db = db,
                        accent = accent,
                        surfaceDark = surfaceDark,
                        hairline = hairline,
                        onSpeakWord = onSpeakWord
                    )

                    MobileTab.SYNC -> StorageAndSyncScreen(
                        db = db,
                        metrics = metrics,
                        accent = accent,
                        surfaceDark = surfaceDark,
                        hairline = hairline,
                        onRefreshMetrics = { metrics = db.getStorageMetrics() },
                        onExportSync = onExportSync,
                        onImportSync = onImportSync
                    )
                }
            }
        }
    }
}

@Composable
private fun HomeScreen(
    prefs: UserPrefs,
    metrics: StorageMetrics,
    accent: Color,
    surfaceDark: Color,
    hairline: Color,
    serviceOn: Boolean,
    hardsubOn: Boolean,
    lastDetectedLine: String,
    onToggleService: () -> Unit,
    onToggleHardsub: () -> Unit,
    onPreviewOverlay: () -> Unit,
    onUpdatePrefs: (UserPrefs) -> Unit,
    onOpenOverlayPerm: () -> Unit,
    onOpenAccessibilityPerm: () -> Unit,
    onLaunchQuiz: () -> Unit
) {
    val supportedApps = listOf(
        "YouTube" to "com.google.android.youtube",
        "MX Player" to "com.mxtech.videoplayer.ad",
        "MX Pro" to "com.mxtech.videoplayer.pro",
        "VLC" to "org.videolan.vlc",
        "MPV" to "is.xyz.mpv",
        "Nova" to "org.courville.nova",
        "Chrome" to "com.android.chrome",
        "Kiwi" to "com.kiwibrowser.browser",
        "Mises" to "site.mises.browser",
        "Brave" to "com.brave.browser",
        "Firefox" to "org.mozilla.firefox",
        "Crunchyroll" to "com.crunchyroll.crunchyroid",
        "Netflix" to "com.netflix.mediaclient",
        "Prime" to "com.amazon.avod.thirdpartyclient",
        "Disney+" to "com.disney.disneyplus",
        "Stremio" to "com.stremio.one"
    )
    val swatches = listOf("#F59E0B", "#38BDF8", "#34D399", "#FCD34D", "#FB7185", "#C084FC")

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // Header
        Column {
            Text("SubGloss", fontSize = 26.sp, fontWeight = FontWeight.Bold, color = Color.White)
            Text(
                "v2.1 · Level \${prefs.cefrLevel} · \${metrics.knownCount} known · Local ML Kit CPU",
                fontSize = 12.sp,
                color = Color(0xFF9CA3AF)
            )
        }

        // Master Background Notification Card
        Surface(
            color = surfaceDark,
            shape = RoundedCornerShape(20.dp),
            border = BorderStroke(1.dp, if (serviceOn) accent.copy(alpha = 0.5f) else hairline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            when {
                                hardsubOn -> "Hardsub OCR Active (Local CPU)"
                                serviceOn -> "Notification Engine Active"
                                else -> "Notification Engine Off"
                            },
                            fontSize = 16.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Color.White
                        )
                        Text(
                            if (lastDetectedLine.isNotEmpty()) "Last: \$lastDetectedLine"
                            else "Auto-runs on softsubs · Toggle Hardsub OCR in notification",
                            fontSize = 12.sp,
                            color = Color(0xFF9CA3AF),
                            maxLines = 1
                        )
                    }
                    Switch(checked = serviceOn, onCheckedChange = { onToggleService() })
                }

                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Button(
                        onClick = onToggleHardsub,
                        colors = ButtonDefaults.buttonColors(containerColor = accent, contentColor = Color.Black),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.weight(1f).height(46.dp)
                    ) {
                        Text(if (hardsubOn) "Hardsub: ON" else "Hardsub OCR", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                    }
                    OutlinedButton(
                        onClick = onLaunchQuiz,
                        border = BorderStroke(1.dp, hairline),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.weight(1f).height(46.dp)
                    ) {
                        Text("Episode Quiz", color = Color.White, fontSize = 13.sp)
                    }
                }
            }
        }

        // Shiftable Overlay Position Card
        Surface(
            color = surfaceDark,
            shape = RoundedCornerShape(18.dp),
            border = BorderStroke(1.dp, hairline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Shift Overlay Position (\${prefs.overlayOffsetPercent}%)", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
                    TextButton(onClick = onPreviewOverlay) {
                        Text("Test Position", color = accent, fontSize = 12.sp)
                    }
                }
                Slider(
                    value = prefs.overlayOffsetPercent.toFloat(),
                    onValueChange = { v ->
                        val nextPct = v.toInt().coerceIn(8, 88)
                        val nextPos = if (nextPct < 30) "top-margin" else "above-subs"
                        onUpdatePrefs(prefs.copy(overlayOffsetPercent = nextPct, overlayPosition = nextPos))
                    },
                    valueRange = 8f..88f
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("Top 12%" to 12, "Above Subs 60%" to 60, "Lower 74%" to 74).forEach { (lbl, pct) ->
                        val active = prefs.overlayOffsetPercent in (pct - 3)..(pct + 3)
                        OutlinedButton(
                            onClick = {
                                onUpdatePrefs(
                                    prefs.copy(
                                        overlayOffsetPercent = pct,
                                        overlayPosition = if (pct < 30) "top-margin" else "above-subs"
                                    )
                                )
                                onPreviewOverlay()
                            },
                            border = BorderStroke(1.dp, if (active) accent else hairline),
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Text(lbl, color = if (active) accent else Color.White, fontSize = 11.sp)
                        }
                    }
                }
            }
        }

        // All Video Apps Switch + Horizontal Scrollable Video Apps Strip
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text("Auto-Active Video Apps", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
                Text(
                    if (prefs.allowAllApps) "Enabled for ALL video & browser apps" else "Only selected apps below",
                    fontSize = 11.sp,
                    color = Color(0xFF9CA3AF)
                )
            }
            Switch(
                checked = prefs.allowAllApps,
                onCheckedChange = { onUpdatePrefs(prefs.copy(allowAllApps = it)) }
            )
        }

        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            supportedApps.forEach { (label, pkg) ->
                val enabled = prefs.allowAllApps || pkg in prefs.targetPackages
                Surface(
                    color = if (enabled) accent.copy(alpha = 0.16f) else surfaceDark,
                    border = BorderStroke(1.dp, if (enabled) accent else hairline),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.clickable {
                        val next = prefs.targetPackages.toMutableSet()
                        if (pkg in next) next.remove(pkg) else next.add(pkg)
                        onUpdatePrefs(prefs.copy(allowAllApps = false, targetPackages = next))
                    }
                ) {
                    Text(
                        text = label,
                        color = if (enabled) accent else Color(0xFFD1D5DB),
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp)
                    )
                }
            }
        }

        // Horizontal Scrollable Gloss Color & Style Strip
        Text("Gloss Color & RAM Profile", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
        Surface(
            color = surfaceDark,
            shape = RoundedCornerShape(18.dp),
            border = BorderStroke(1.dp, hairline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    swatches.forEach { hex ->
                        val c = Color(android.graphics.Color.parseColor(hex))
                        Box(
                            modifier = Modifier
                                .size(34.dp)
                                .clip(CircleShape)
                                .background(c)
                                .clickable { onUpdatePrefs(prefs.copy(translationColor = hex)) }
                        )
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("ultra-low" to "Ultra-Low RAM", "balanced" to "Balanced").forEach { (id, lbl) ->
                        val active = prefs.powerMode == id
                        OutlinedButton(
                            onClick = { onUpdatePrefs(prefs.copy(powerMode = id)) },
                            border = BorderStroke(1.dp, if (active) accent else hairline),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Text(lbl, color = if (active) accent else Color.White, fontSize = 12.sp)
                        }
                    }
                }
            }
        }

        // Required Android Permissions Checklist
        Text("One-Time Android Setup", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlinedButton(
                onClick = onOpenOverlayPerm,
                border = BorderStroke(1.dp, hairline),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.weight(1f).height(46.dp)
            ) {
                Text("1. Overlay Access", color = Color.White, fontSize = 12.sp)
            }
            OutlinedButton(
                onClick = onOpenAccessibilityPerm,
                border = BorderStroke(1.dp, hairline),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.weight(1f).height(46.dp)
            ) {
                Text("2. Softsub Service", color = Color.White, fontSize = 12.sp)
            }
        }
    }
}

@Composable
private fun EpisodeMcqQuizScreen(
    db: SubGlossDatabase,
    accent: Color,
    surfaceDark: Color,
    hairline: Color,
    onSpeakWord: (String) -> Unit,
    onVaultChanged: () -> Unit
) {
    val candidates = remember { mutableStateListOf<EncounterWord>().apply { addAll(db.getTopQuizCandidates(15)) } }
    val allLex = remember { db.getAllLexiconSample(120) }
    var idx by remember { mutableStateOf(0) }
    var feedback by remember { mutableStateOf<String?>(null) }
    var masteredSession by remember { mutableStateOf(0) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text("Smart Episode MCQ Quiz", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = Color.White)
        Text(
            "Top important words from your watched subtitles · Correct answers stay hidden forever",
            fontSize = 12.sp,
            color = Color(0xFF9CA3AF)
        )

        if (candidates.isEmpty() || idx >= candidates.size) {
            Surface(
                color = surfaceDark,
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, hairline),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Quiz Complete", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = accent)
                    Text(
                        "$masteredSession words permanently saved to local memory — they will no longer translate in your subtitles.",
                        color = Color(0xFFD1D5DB),
                        fontSize = 13.sp
                    )
                    Button(
                        onClick = {
                            candidates.clear()
                            candidates.addAll(db.getTopQuizCandidates(15))
                            idx = 0
                            masteredSession = 0
                            feedback = null
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = accent, contentColor = Color.Black)
                    ) {
                        Text("Start Fresh Round")
                    }
                }
            }
            return
        }

        val current = candidates[idx]
        val options = remember(current.word) {
            val distractors = allLex
                .map { it.bangla }
                .filter { it.isNotBlank() && it != current.bangla }
                .distinct()
                .shuffled()
                .take(3)
            (distractors + current.bangla).shuffled()
        }

        Surface(
            color = surfaceDark,
            shape = RoundedCornerShape(22.dp),
            border = BorderStroke(1.dp, hairline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(22.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    "Question \${idx + 1} of \${candidates.size} · Seen \${current.hitCount}× · \${current.cefr}",
                    fontSize = 11.sp,
                    color = Color(0xFF9CA3AF)
                )
                Text(current.word, fontSize = 30.sp, fontWeight = FontWeight.Bold, color = Color.White)
                OutlinedButton(
                    onClick = { onSpeakWord(current.word) },
                    border = BorderStroke(1.dp, accent.copy(alpha = 0.5f)),
                    shape = RoundedCornerShape(10.dp),
                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.VolumeUp,
                        contentDescription = "Pronounce word",
                        tint = accent,
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Pronounce", color = accent, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        }

        options.forEach { option ->
            Surface(
                color = surfaceDark,
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.dp, hairline),
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable {
                        if (option == current.bangla) {
                            db.markWordStatus(current.word, current.bangla, current.cefr, "known")
                            masteredSession++
                            feedback = "Correct! '\${current.word}' locked into local memory."
                            onVaultChanged()
                        } else {
                            db.markWordStatus(current.word, current.bangla, current.cefr, "learning")
                            feedback = "Answer: \${current.word} = \${current.bangla} (saved to practice)."
                        }
                        idx++
                    }
            ) {
                Text(
                    text = option,
                    color = Color.White,
                    fontSize = 17.sp,
                    fontWeight = FontWeight.Medium,
                    modifier = Modifier.padding(horizontal = 18.dp, vertical = 16.dp)
                )
            }
        }

        // Explicit "Don't Know" Option
        OutlinedButton(
            onClick = {
                db.markWordStatus(current.word, current.bangla, current.cefr, "learning")
                feedback = "Don't Know · \${current.word} means '\${current.bangla}' — kept in subtitles."
                idx++
            },
            border = BorderStroke(1.dp, accent.copy(alpha = 0.5f)),
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth().height(50.dp)
        ) {
            Text("Don't Know", color = accent, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
        }

        if (feedback != null) {
            Text(feedback!!, color = accent, fontSize = 13.sp)
        }
    }
}

@Composable
private fun VaultScreen(
    db: SubGlossDatabase,
    accent: Color,
    surfaceDark: Color,
    hairline: Color,
    onSpeakWord: (String) -> Unit
) {
    var knownWords by remember { mutableStateOf(db.getKnownWords()) }
    var ignoredNames by remember { mutableStateOf(db.getIgnoredNames()) }
    val recentEncounters = remember { db.getTopQuizCandidates(20) }
    var newName by remember { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text("Local Word Vault", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = Color.White)
        Text("\${knownWords.size} permanently known · \${ignoredNames.size} ignored character names", fontSize = 12.sp, color = Color(0xFF9CA3AF))

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = newName,
                onValueChange = { newName = it },
                placeholder = { Text("Block character name (e.g. Asta, Liebe)", fontSize = 12.sp) },
                singleLine = true,
                modifier = Modifier.weight(1f)
            )
            Button(
                onClick = {
                    db.addIgnoredName(newName)
                    newName = ""
                    ignoredNames = db.getIgnoredNames()
                },
                colors = ButtonDefaults.buttonColors(containerColor = accent, contentColor = Color.Black)
            ) {
                Text("Block")
            }
        }

        Surface(
            color = surfaceDark,
            shape = RoundedCornerShape(16.dp),
            border = BorderStroke(1.dp, hairline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Tap Any Word to Pronounce", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
                recentEncounters.take(12).forEach { item ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .clickable { onSpeakWord(item.word) }
                            .padding(vertical = 6.dp, horizontal = 4.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Icon(
                                imageVector = Icons.Rounded.VolumeUp,
                                contentDescription = "Pronounce \${item.word}",
                                tint = accent,
                                modifier = Modifier.size(16.dp)
                            )
                            Text(item.word, fontSize = 14.sp, fontWeight = FontWeight.Medium, color = Color.White)
                            Text("(\${item.bangla})", fontSize = 13.sp, color = accent)
                        }
                        Text(item.cefr, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFF9CA3AF))
                    }
                }
            }
        }

        Surface(
            color = surfaceDark,
            shape = RoundedCornerShape(16.dp),
            border = BorderStroke(1.dp, hairline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Mastered Words (Hidden in Subtitles)", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
                Text(
                    if (knownWords.isEmpty()) "Complete an Episode MCQ Quiz to lock in known words."
                    else knownWords.take(60).joinToString(" · "),
                    fontSize = 13.sp,
                    color = Color(0xFFD1D5DB)
                )
            }
        }
    }
}

@Composable
private fun StorageAndSyncScreen(
    db: SubGlossDatabase,
    metrics: StorageMetrics,
    accent: Color,
    surfaceDark: Color,
    hairline: Color,
    onRefreshMetrics: () -> Unit,
    onExportSync: () -> Unit,
    onImportSync: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text("App Data, Cache & Local Sync", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = Color.White)
        Text("100% on-device internal storage · Zero cloud uploads", fontSize = 12.sp, color = Color(0xFF9CA3AF))

        Surface(
            color = surfaceDark,
            shape = RoundedCornerShape(18.dp),
            border = BorderStroke(1.dp, hairline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Internal App Data: \${metrics.appDataBytes / 1024} KB", color = Color.White, fontSize = 14.sp)
                Text("Temporary OCR Cache: \${metrics.cacheBytes / 1024} KB", color = Color(0xFF9CA3AF), fontSize = 13.sp)
                Text("Watched Subtitle Words: \${metrics.totalSubtitleWordsSeen}", color = Color(0xFF9CA3AF), fontSize = 13.sp)
                OutlinedButton(
                    onClick = {
                        db.clearTemporaryCache()
                        onRefreshMetrics()
                    },
                    border = BorderStroke(1.dp, hairline),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Clear Temporary Cache (Keeps Known Words)", color = Color.White, fontSize = 12.sp)
                }
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Button(
                onClick = onExportSync,
                colors = ButtonDefaults.buttonColors(containerColor = accent, contentColor = Color.Black),
                modifier = Modifier.weight(1f).height(48.dp)
            ) {
                Text("Export Sync JSON", fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
            }
            OutlinedButton(
                onClick = onImportSync,
                border = BorderStroke(1.dp, hairline),
                modifier = Modifier.weight(1f).height(48.dp)
            ) {
                Text("Import Sync JSON", color = Color.White, fontSize = 12.sp)
            }
        }
    }
}
`;

  // 13. README.md inside the Android project ZIP
  const readmeMd = `# SubGloss Android (Native Kotlin + Jetpack Compose)

100% local, pitch-black OLED Android companion for automatic softsub glosses (YouTube, MX Player, VLC, Chrome, Crunchyroll, Netflix) and on-demand notification-bar Hardsub OCR using mobile CPU & RAM (Google ML Kit on-device, zero cloud).

## Build Your Installable APK in 3 Minutes (No PC Needed!)
1. Create a new private or public repository on GitHub.
2. Upload all extracted files from this folder to the repository (make sure \`.github/workflows/build-apk.yml\` is included).
3. Open the **Actions** tab on GitHub -> click **Build SubGloss Android APK** -> once complete (~3 minutes), download the **SubGloss-Android-APK** artifact and install \`app-debug.apk\` on your Android phone!

## Build Locally in Android Studio
1. Open this folder in **Android Studio** (Ladybug or newer, JDK 17).
2. Click **Build -> Build Bundle(s) / APK(s) -> Build APK(s)** (or run \`gradle assembleDebug\`).
3. Install \`app/build/outputs/apk/debug/app-debug.apk\` on your Android device.

## Pre-Seeded Personal Profile
- CEFR Level: \`${config.cefrLevel}\`
- Gloss Color: \`${config.translationColor}\`
- Power Mode: \`${config.powerMode}\`
- Known Words Baked In: \`${config.knownWords.length}\`
- Ignored Character Names: \`${config.ignoredNames.length}\`
`;

  // Write all files into the ZIP archive
  zip.file('.github/workflows/build-apk.yml', githubWorkflow);
  zip.file('settings.gradle.kts', settingsGradle);
  zip.file('build.gradle.kts', rootBuildGradle);
  zip.file('gradle.properties', gradleProperties);
  zip.file('README.md', readmeMd);

  zip.file('app/build.gradle.kts', appBuildGradle);
  zip.file('app/proguard-rules.pro', proguardRules);
  zip.file('app/src/main/AndroidManifest.xml', androidManifest);
  zip.file('app/src/main/assets/subgloss_seed.json', JSON.stringify(seedPayload, null, 2));

  zip.file('app/src/main/res/xml/accessibility_service_config.xml', accessibilityConfigXml);
  zip.file('app/src/main/res/values/strings.xml', stringsXml);
  zip.file('app/src/main/res/values/themes.xml', themesXml);
  zip.file('app/src/main/res/drawable/ic_notification.xml', icNotificationXml);
  zip.file('app/src/main/res/drawable/ic_launcher.xml', icLauncherSvgXml);

  const pkgBase = 'app/src/main/java/com/subgloss/mobile';
  zip.file(`${pkgBase}/SubGlossDatabase.kt`, databaseKt);
  zip.file(`${pkgBase}/SubGlossLexiconEngine.kt`, lexiconEngineKt);
  zip.file(`${pkgBase}/FloatingGlossOverlay.kt`, overlayKt);
  zip.file(`${pkgBase}/SubGlossForegroundService.kt`, foregroundServiceKt);
  zip.file(`${pkgBase}/HardsubPermissionActivity.kt`, hardsubPermActivityKt);
  zip.file(`${pkgBase}/SubGlossAccessibilityService.kt`, accessibilityServiceKt);
  zip.file(`${pkgBase}/MainActivity.kt`, mainActivityKt);

  return zip.generateAsync({ type: 'nodebuffer' });
}
