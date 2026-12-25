import type { CefrLevel, VocabItem, WordGloss } from '../types';

/**
 * Curated 120-word CEFR-graded English-to-Bangla vocabulary bank (strictly 20 per level A1–C2).
 * Calibrated around real-world Oxford 3000/5000 + spoken anime & cinema frequency bands,
 * rising smoothly from everyday A1 words to sharp C1/C2 literary, tactical, and sci-fi vocabulary.
 * Every Bangla translation is strictly 1 single crisp word so subtitles stay uncluttered.
 */
export const VOCAB_BANK: VocabItem[] = [
  // ===================== A1 (Beginner — true everyday basics) =====================
  { word: 'water', bangla: 'পানি', cefr: 'A1', pos: 'noun', example: 'Give him some cold water after the run.', distractors: ['আগুন', 'বাতাস', 'পাথর'] },
  { word: 'house', bangla: 'বাড়ি', cefr: 'A1', pos: 'noun', example: 'We met outside the old wooden house.', distractors: ['রাস্তা', 'নদী', 'বাগান'] },
  { word: 'friend', bangla: 'বন্ধু', cefr: 'A1', pos: 'noun', example: 'A true friend never leaves you behind.', distractors: ['শত্রু', 'অতিথি', 'শিক্ষক'] },
  { word: 'family', bangla: 'পরিবার', cefr: 'A1', pos: 'noun', example: 'He fought to keep his family safe.', distractors: ['শহর', 'ভ্রমণ', 'উৎসব'] },
  { word: 'morning', bangla: 'সকাল', cefr: 'A1', pos: 'noun', example: 'Training starts early in the morning.', distractors: ['রাত', 'দুপুর', 'সন্ধ্যা'] },
  { word: 'hungry', bangla: 'ক্ষুধার্ত', cefr: 'A1', pos: 'adj', example: 'Everyone felt hungry after the long walk.', distractors: ['ক্লান্ত', 'খুশি', 'নীরব'] },
  { word: 'afraid', bangla: 'ভীত', cefr: 'A1', pos: 'adj', example: 'Do not be afraid of the dark forest.', distractors: ['সাহসী', 'শান্ত', 'রাগান্বিত'] },
  { word: 'listen', bangla: 'শোনা', cefr: 'A1', pos: 'verb', example: 'Listen closely to the captain’s plan.', distractors: ['বলা', 'দেখা', 'লেখা'] },
  { word: 'answer', bangla: 'উত্তর', cefr: 'A1', pos: 'noun', example: 'She waited quietly for his answer.', distractors: ['প্রশ্ন', 'চিঠি', 'গল্প'] },
  { word: 'finish', bangla: 'শেষ', cefr: 'A1', pos: 'verb', example: 'We must finish this job before sunset.', distractors: ['শুরু', 'বিরতি', 'খোঁজা'] },
  { word: 'strong', bangla: 'শক্তিশালী', cefr: 'A1', pos: 'adj', example: 'You have grown much stronger this year.', distractors: ['দুর্বল', 'ছোট', 'ধীর'] },
  { word: 'ready', bangla: 'প্রস্তুত', cefr: 'A1', pos: 'adj', example: 'Get ready because the gate is opening.', distractors: ['ব্যস্ত', 'অসুস্থ', 'খালি'] },
  { word: 'important', bangla: 'গুরুত্বপূর্ণ', cefr: 'A1', pos: 'adj', example: 'I have something very important to tell you.', distractors: ['সাধারণ', 'সস্তা', 'পুরোনো'] },
  { word: 'sleep', bangla: 'ঘুম', cefr: 'A1', pos: 'verb', example: 'Get some sleep while you still can.', distractors: ['দৌড়ানো', 'খাওয়া', 'হাসা'] },
  { word: 'happy', bangla: 'খুশি', cefr: 'A1', pos: 'adj', example: 'She looked genuinely happy to see him.', distractors: ['দুঃখিত', 'বিরক্ত', 'ভীত'] },
  { word: 'clean', bangla: 'পরিষ্কার', cefr: 'A1', pos: 'adj', example: 'Keep the blade clean and sharp.', distractors: ['নোংরা', 'ভারী', 'গরম'] },
  { word: 'carry', bangla: 'বহন', cefr: 'A1', pos: 'verb', example: 'Can you carry these supplies upstairs?', distractors: ['ফেলা', 'ভাঙা', 'লুকানো'] },
  { word: 'build', bangla: 'নির্মাণ', cefr: 'A1', pos: 'verb', example: 'They worked together to build a shelter.', distractors: ['ধ্বংস', 'বিক্রি', 'বন্ধ'] },
  { word: 'teach', bangla: 'শেখানো', cefr: 'A1', pos: 'verb', example: 'Will you teach me that sword stance?', distractors: ['ভুলে', 'হারানো', 'খোলা'] },
  { word: 'laugh', bangla: 'হাসি', cefr: 'A1', pos: 'verb', example: 'Even in trouble, he managed to laugh.', distractors: ['কান্না', 'চিৎকার', 'রাগ'] },

  // ===================== A2 (Elementary — everyday anime & movie dialogue) =====================
  { word: 'promise', bangla: 'প্রতিশ্রুতি', cefr: 'A2', pos: 'noun', example: 'He kept his promise to return home.', distractors: ['সন্দেহ', 'অভিযোগ', 'ভুল'] },
  { word: 'danger', bangla: 'বিপদ', cefr: 'A2', pos: 'noun', example: 'They sensed real danger ahead on the road.', distractors: ['উৎসব', 'পুরস্কার', 'সাহায্য'] },
  { word: 'escape', bangla: 'পলায়ন', cefr: 'A2', pos: 'verb', example: 'There was only one narrow way to escape.', distractors: ['প্রবেশ', 'অবস্থান', 'দর্শন'] },
  { word: 'secret', bangla: 'গোপন', cefr: 'A2', pos: 'noun', example: 'No one could keep that secret forever.', distractors: ['খবর', 'গল্প', 'প্রশ্ন'] },
  { word: 'strange', bangla: 'অদ্ভুত', cefr: 'A2', pos: 'adj', example: 'A strange blue light appeared in the sky.', distractors: ['সাধারণ', 'পুরোনো', 'সুন্দর'] },
  { word: 'memory', bangla: 'স্মৃতি', cefr: 'A2', pos: 'noun', example: 'That childhood memory never faded away.', distractors: ['স্বপ্ন', 'ভবিষ্যৎ', 'চিন্তা'] },
  { word: 'shadow', bangla: 'ছায়া', cefr: 'A2', pos: 'noun', example: 'Something moved swiftly inside the shadow.', distractors: ['আলো', 'আগুন', 'মেঘ'] },
  { word: 'enemy', bangla: 'শত্রু', cefr: 'A2', pos: 'noun', example: 'The enemy army crossed the northern river.', distractors: ['মিত্র', 'নেতা', 'সৈন্য'] },
  { word: 'battle', bangla: 'যুদ্ধ', cefr: 'A2', pos: 'noun', example: 'The final battle decides the kingdom’s fate.', distractors: ['শান্তি', 'চুক্তি', 'ভ্রমণ'] },
  { word: 'protect', bangla: 'রক্ষা', cefr: 'A2', pos: 'verb', example: 'I swore an oath to protect this village.', distractors: ['আক্রমণ', 'ধ্বংস', 'ত্যাগ'] },
  { word: 'search', bangla: 'অনুসন্ধান', cefr: 'A2', pos: 'noun', example: 'The search for the lost scroll lasted days.', distractors: ['বিশ্রাম', 'খেলা', 'বিজয়'] },
  { word: 'decide', bangla: 'সিদ্ধান্ত', cefr: 'A2', pos: 'verb', example: 'You must decide which side you stand on.', distractors: ['প্রতীক্ষা', 'গান', 'আঁকা'] },
  { word: 'distance', bangla: 'দূরত্ব', cefr: 'A2', pos: 'noun', example: 'Torches flickered across the dark distance.', distractors: ['উচ্চতা', 'ওজন', 'সময়'] },
  { word: 'sudden', bangla: 'হঠাৎ', cefr: 'A2', pos: 'adj', example: 'A sudden gust blew out every lantern.', distractors: ['ধীর', 'নিয়মিত', 'শান্ত'] },
  { word: 'believe', bangla: 'বিশ্বাস', cefr: 'A2', pos: 'verb', example: 'I still believe we can change the outcome.', distractors: ['অস্বীকার', 'ভয়', 'রাগ'] },
  { word: 'forever', bangla: 'চিরকাল', cefr: 'A2', pos: 'adv', example: 'Nothing in this world stays the same forever.', distractors: ['কখনো', 'আজকে', 'দ্রুত'] },
  { word: 'mistake', bangla: 'ভুল', cefr: 'A2', pos: 'noun', example: 'Trusting that merchant was a costly mistake.', distractors: ['সাফল্য', 'সত্য', 'সুযোগ'] },
  { word: 'warning', bangla: 'সতর্কবার্তা', cefr: 'A2', pos: 'noun', example: 'They ignored the scout’s earliest warning.', distractors: ['নিমন্ত্রণ', 'প্রশংসা', 'উপহার'] },
  { word: 'discover', bangla: 'আবিষ্কার', cefr: 'A2', pos: 'verb', example: 'We might discover a hidden passage below.', distractors: ['লুকানো', 'বিস্মৃতি', 'ভাঙন'] },
  { word: 'castle', bangla: 'দুর্গ', cefr: 'A2', pos: 'noun', example: 'Smoke rose above the royal stone castle.', distractors: ['জাহাজ', 'সেতু', 'বাজার'] },

  // ===================== B1 (Intermediate — core anime & cinema storytelling) =====================
  { word: 'courage', bangla: 'সাহস', cefr: 'B1', pos: 'noun', example: 'It took real courage to face the dragon alone.', distractors: ['আলস্য', 'ভয়', 'অভ্যাস'] },
  { word: 'evidence', bangla: 'প্রমাণ', cefr: 'B1', pos: 'noun', example: 'That broken seal is all the evidence we need.', distractors: ['অনুমান', 'গুজব', 'ইচ্ছা'] },
  { word: 'survive', bangla: 'টিঁকে', cefr: 'B1', pos: 'verb', example: 'Only a handful of knights survived the ambush.', distractors: ['হারানো', 'নির্মাণ', 'ভ্রমণ'] },
  { word: 'whisper', bangla: 'ফিসফিস', cefr: 'B1', pos: 'verb', example: 'She leaned close to whisper the password.', distractors: ['চিৎকার', 'হাসি', 'কান্না'] },
  { word: 'struggle', bangla: 'সংগ্রাম', cefr: 'B1', pos: 'noun', example: 'Every step up the frozen cliff was a struggle.', distractors: ['বিজয়', 'আনন্দ', 'বিরতি'] },
  { word: 'witness', bangla: 'সাক্ষী', cefr: 'B1', pos: 'noun', example: 'The sole witness vanished before the trial.', distractors: ['বিচারক', 'অপরাধী', 'দর্শক'] },
  { word: 'betray', bangla: 'বিশ্বাসঘাতকতা', cefr: 'B1', pos: 'verb', example: 'I never thought my comrade would betray us.', distractors: ['সমর্থন', 'ক্ষমা', 'উদ্ধার'] },
  { word: 'sacrifice', bangla: 'ত্যাগ', cefr: 'B1', pos: 'noun', example: 'Their victory demanded a terrible sacrifice.', distractors: ['পুরস্কার', 'লোভ', 'আনন্দ'] },
  { word: 'forbidden', bangla: 'নিষিদ্ধ', cefr: 'B1', pos: 'adj', example: 'He opened the forbidden book inside the vault.', distractors: ['অনুমোদিত', 'সাধারণ', 'প্রকাশ্য'] },
  { word: 'authority', bangla: 'কর্তৃত্ব', cefr: 'B1', pos: 'noun', example: 'Who gave you the authority to arrest him?', distractors: ['দুর্বলতা', 'অনুরোধ', 'ভয়'] },
  { word: 'strategy', bangla: 'কৌশল', cefr: 'B1', pos: 'noun', example: 'We need a sharper strategy for the siege.', distractors: ['দুর্ঘটনা', 'বিশ্রাম', 'ভুল'] },
  { word: 'ancient', bangla: 'প্রাচীন', cefr: 'B1', pos: 'adj', example: 'An ancient rune glowed beneath the altar.', distractors: ['আধুনিক', 'নতুন', 'কৃত্রিম'] },
  { word: 'revenge', bangla: 'প্রতিশোধ', cefr: 'B1', pos: 'noun', example: 'Revenge will only leave your heart empty.', distractors: ['ক্ষমা', 'করুণা', 'শান্তি'] },
  { word: 'destiny', bangla: 'নিয়তি', cefr: 'B1', pos: 'noun', example: 'No prophecy can lock away your own destiny.', distractors: ['অভ্যাস', 'সন্দেহ', 'অতীত'] },
  { word: 'hesitate', bangla: 'দ্বিধা', cefr: 'B1', pos: 'verb', example: 'If you hesitate for a second, you lose.', distractors: ['ত্বরা', 'সম্মতি', 'অভিযোগ'] },
  { word: 'persuade', bangla: 'রাজি', cefr: 'B1', pos: 'verb', example: 'She tried to persuade the council to wait.', distractors: ['বাধা', 'আদেশ', 'সমালোচনা'] },
  { word: 'suspicion', bangla: 'সন্দেহ', cefr: 'B1', pos: 'noun', example: 'That single lie raised immediate suspicion.', distractors: ['আস্থা', 'নিশ্চয়তা', 'সহানুভূতি'] },
  { word: 'obstacle', bangla: 'বাধা', cefr: 'B1', pos: 'noun', example: 'The sheer ice wall was our final obstacle.', distractors: ['সহায়তা', 'লক্ষ্য', 'পথ'] },
  { word: 'compromise', bangla: 'আপস', cefr: 'B1', pos: 'noun', example: 'Neither faction would accept a compromise.', distractors: ['বিজয়', 'প্রতিযোগিতা', 'দাবি'] },
  { word: 'tragic', bangla: 'মর্মান্তিক', cefr: 'B1', pos: 'adj', example: 'The legend ended on a deeply tragic note.', distractors: ['হাস্যকর', 'আনন্দময়', 'সাধারণ'] },

  // ===================== B2 (Upper Intermediate — dramatic cinema, sci-fi & thriller) =====================
  { word: 'consequence', bangla: 'পরিণতি', cefr: 'B2', pos: 'noun', example: 'Every broken vow carries a heavy consequence.', distractors: ['কারণ', 'উদ্যোগ', 'সুবিধা'] },
  { word: 'reluctant', bangla: 'অনিচ্ছুক', cefr: 'B2', pos: 'adj', example: 'He was reluctant to reveal his true name.', distractors: ['উৎসাহী', 'নিশ্চিত', 'প্রস্তুত'] },
  { word: 'threshold', bangla: 'সীমারেখা', cefr: 'B2', pos: 'noun', example: 'Power levels just crossed the safety threshold.', distractors: ['উৎস', 'কেন্দ্র', 'সমাধান'] },
  { word: 'verdict', bangla: 'রায়', cefr: 'B2', pos: 'noun', example: 'The entire hall fell silent for the verdict.', distractors: ['অভিযোগ', 'দলিল', 'শপথ'] },
  { word: 'fragile', bangla: 'ভঙ্গুর', cefr: 'B2', pos: 'adj', example: 'Their alliance remained dangerously fragile.', distractors: ['মজবুত', 'স্থায়ী', 'কঠিন'] },
  { word: 'abrupt', bangla: 'আকস্মিক', cefr: 'B2', pos: 'adj', example: 'The transmission came to an abrupt halt.', distractors: ['ধারাবাহিক', 'মসৃণ', 'দীর্ঘ'] },
  { word: 'vital', bangla: 'অপরিহার্য', cefr: 'B2', pos: 'adj', example: 'Protecting the healer is vital for survival.', distractors: ['তুচ্ছ', 'বিকল্প', 'অস্থায়ী'] },
  { word: 'endure', bangla: 'সহ্য', cefr: 'B2', pos: 'verb', example: 'Few warriors could endure that crushing pressure.', distractors: ['বর্জন', 'পরিত্যাগ', 'উপেক্ষা'] },
  { word: 'confine', bangla: 'সীমাবদ্ধ', cefr: 'B2', pos: 'verb', example: 'They tried to confine the beast underground.', distractors: ['বিস্তৃত', 'মুক্ত', 'প্রচারিত'] },
  { word: 'scarce', bangla: 'দুর্লভ', cefr: 'B2', pos: 'adj', example: 'Clean water grew scarce inside the bunker.', distractors: ['প্রচুর', 'সস্তা', 'সহজলভ্য'] },
  { word: 'resilience', bangla: 'সহনশীলতা', cefr: 'B2', pos: 'noun', example: 'Her quiet resilience inspired the whole squad.', distractors: ['দুর্বলতা', 'উদাসীনতা', 'অহংকার'] },
  { word: 'treacherous', bangla: 'বিপজ্জনক', cefr: 'B2', pos: 'adj', example: 'Loose rock makes the mountain ridge treacherous.', distractors: ['নিরাপদ', 'মনোরম', 'প্রশস্ত'] },
  { word: 'inevitable', bangla: 'অনিবার্য', cefr: 'B2', pos: 'adj', example: 'A clash between the two rivals felt inevitable.', distractors: ['অসম্ভব', 'আকস্মিক', 'ঐচ্ছিক'] },
  { word: 'ambiguous', bangla: 'অস্পষ্ট', cefr: 'B2', pos: 'adj', example: 'The oracle left an intentionally ambiguous clue.', distractors: ['সুস্পষ্ট', 'সংক্ষিপ্ত', 'নির্ভুল'] },
  { word: 'perseverance', bangla: 'অধ্যবসায়', cefr: 'B2', pos: 'noun', example: 'Only sheer perseverance carried him to the summit.', distractors: ['অস্থিরতা', 'হতাশা', 'অবহেলা'] },
  { word: 'deteriorate', bangla: 'অবনতি', cefr: 'B2', pos: 'verb', example: 'His condition will deteriorate without medicine.', distractors: ['উন্নতি', 'স্থিতিশীলতা', 'পুনরুদ্ধার'] },
  { word: 'vulnerable', bangla: 'অরক্ষিত', cefr: 'B2', pos: 'adj', example: 'Dropping the barrier leaves the city vulnerable.', distractors: ['সুরক্ষিত', 'অজেয়', 'কঠিন'] },
  { word: 'reckless', bangla: 'বেপরোয়া', cefr: 'B2', pos: 'adj', example: 'Charging in alone was a reckless gamble.', distractors: ['সতর্ক', 'শান্ত', 'ধীর'] },
  { word: 'conspiracy', bangla: 'ষড়যন্ত্র', cefr: 'B2', pos: 'noun', example: 'The detective uncovered a royal conspiracy.', distractors: ['চুক্তি', 'উৎসব', 'পুরস্কার'] },
  { word: 'manipulate', bangla: 'নিয়ন্ত্রণ', cefr: 'B2', pos: 'verb', example: 'He knew how to manipulate people from the shadows.', distractors: ['সাহায্য', 'ক্ষমা', 'অনুসরণ'] },

  // ===================== C1 (Advanced — high-level tactical, sci-fi & legal cinema) =====================
  { word: 'trajectory', bangla: 'গতিপথ', cefr: 'C1', pos: 'noun', example: 'Recalculate the orbital trajectory immediately.', distractors: ['ভরবেগ', 'তাপমাত্রা', 'অবস্থান'] },
  { word: 'anomaly', bangla: 'অস্বাভাবিকতা', cefr: 'C1', pos: 'noun', example: 'Sensors flagged a strange gravity anomaly.', distractors: ['সামঞ্জস্য', 'নিয়ম', 'প্রমাণ'] },
  { word: 'precedent', bangla: 'দৃষ্টান্ত', cefr: 'C1', pos: 'noun', example: 'This ruling sets a dangerous precedent.', distractors: ['ভবিষ্যৎ', 'বিচ্যুতি', 'বাধা'] },
  { word: 'scrutiny', bangla: 'যাচাই', cefr: 'C1', pos: 'noun', example: 'Every ledger entry fell under intense scrutiny.', distractors: ['অবহেলা', 'প্রশংসা', 'গোপনীয়তা'] },
  { word: 'mitigate', bangla: 'প্রশমন', cefr: 'C1', pos: 'verb', example: 'We must mitigate the fallout before dawn.', distractors: ['বৃদ্ধি', 'উৎপাদন', 'উপেক্ষা'] },
  { word: 'jeopardize', bangla: 'বিপন্ন', cefr: 'C1', pos: 'verb', example: 'One careless broadcast could jeopardize the crew.', distractors: ['সুরক্ষা', 'ত্বরান্বিত', 'সমর্থন'] },
  { word: 'pragmatic', bangla: 'বাস্তববাদী', cefr: 'C1', pos: 'adj', example: 'We need a pragmatic plan, not wishful thinking.', distractors: ['কল্পনাপ্রবণ', 'আবেগপ্রবণ', 'অনমনীয়'] },
  { word: 'formidable', bangla: 'দুর্দান্ত', cefr: 'C1', pos: 'adj', example: 'The demon general proved a formidable foe.', distractors: ['তুচ্ছ', 'সহজ', 'দুর্বল'] },
  { word: 'alleviate', bangla: 'লাঘব', cefr: 'C1', pos: 'verb', example: 'Herbal tea helped alleviate the fever.', distractors: ['জটিলতা', 'বিলম্ব', 'নিশ্চয়তা'] },
  { word: 'repercussion', bangla: 'প্রতিক্রিয়া', cefr: 'C1', pos: 'noun', example: 'They underestimated the political repercussion.', distractors: ['পুরস্কার', 'উৎপত্তি', 'অনুমতি'] },
  { word: 'unprecedented', bangla: 'অভূতপূর্ব', cefr: 'C1', pos: 'adj', example: 'We are witnessing an unprecedented energy surge.', distractors: ['প্রচলিত', 'পুনরাবৃত্ত', 'অনুমেয়'] },
  { word: 'corroborate', bangla: 'সমর্থন', cefr: 'C1', pos: 'verb', example: 'Flight logs corroborate the captain’s testimony.', distractors: ['খণ্ডন', 'গোপন', 'অবমূল্যায়ন'] },
  { word: 'equilibrium', bangla: 'ভারসাম্য', cefr: 'C1', pos: 'noun', example: 'Cabin pressure slowly returned to equilibrium.', distractors: ['বিশৃঙ্খলা', 'বিস্তৃতি', 'সংকোচন'] },
  { word: 'exacerbate', bangla: 'তীব্রতর', cefr: 'C1', pos: 'verb', example: 'Panic will only exacerbate the crisis.', distractors: ['উপশম', 'সমাধান', 'স্থগিত'] },
  { word: 'clandestine', bangla: 'গুপ্ত', cefr: 'C1', pos: 'adj', example: 'He uncovered a clandestine guild network.', distractors: ['প্রকাশ্য', 'আনুষ্ঠানিক', 'বৈধ'] },
  { word: 'conspicuous', bangla: 'সুস্পষ্ট', cefr: 'C1', pos: 'adj', example: 'His sudden absence was highly conspicuous.', distractors: ['অদৃশ্য', 'তুচ্ছ', 'অপ্রাসঙ্গিক'] },
  { word: 'tenuous', bangla: 'ক্ষীণ', cefr: 'C1', pos: 'adj', example: 'Their hold over the border remains tenuous.', distractors: ['অকাট্য', 'সুদৃঢ়', 'সরাসরি'] },
  { word: 'catalyst', bangla: 'অনুঘটক', cefr: 'C1', pos: 'noun', example: 'That single betrayal became the catalyst for war.', distractors: ['প্রতিবন্ধক', 'ফলাফল', 'পরিসমাপ্তি'] },
  { word: 'reconcile', bangla: 'মীমাংসা', cefr: 'C1', pos: 'verb', example: 'We cannot reconcile these two conflicting accounts.', distractors: ['বিচ্ছিন্ন', 'উত্তেজিত', 'বর্জন'] },
  { word: 'discrepancy', bangla: 'গরমিল', cefr: 'C1', pos: 'noun', example: 'There is a glaring discrepancy in the timeline.', distractors: ['সাদৃশ্য', 'ঐকমত্য', 'নিশ্চয়তা'] },

  // ===================== C2 (Mastery — literary, philosophical & rare elevated dialogue) =====================
  { word: 'ostensibly', bangla: 'আপাতদৃষ্টিতে', cefr: 'C2', pos: 'adv', example: 'Ostensibly a peace envoy, he came as a spy.', distractors: ['প্রকৃতপক্ষে', 'আকস্মিকভাবে', 'স্বেচ্ছায়'] },
  { word: 'immutable', bangla: 'অপরিবর্তনীয়', cefr: 'C2', pos: 'adj', example: 'Time obeys strict, immutable laws.', distractors: ['নমনীয়', 'ক্ষণস্থায়ী', 'অনিশ্চিত'] },
  { word: 'ubiquitous', bangla: 'সর্বব্যাপী', cefr: 'C2', pos: 'adj', example: 'Surveillance drones grew ubiquitous across the city.', distractors: ['বিরল', 'স্থানীয়', 'বিলুপ্ত'] },
  { word: 'perfunctory', bangla: 'দায়সারা', cefr: 'C2', pos: 'adj', example: 'The guard gave the pass only a perfunctory glance.', distractors: ['গভীর', 'আন্তরিক', 'পুঙ্খানুপুঙ্খ'] },
  { word: 'acumen', bangla: 'বিচক্ষণতা', cefr: 'C2', pos: 'noun', example: 'Her tactical acumen outsmarted the empire.', distractors: ['অজ্ঞতা', 'ভীরুতা', 'অবসাদ'] },
  { word: 'reticent', bangla: 'স্বল্পভাষী', cefr: 'C2', pos: 'adj', example: 'The old archivist stayed reticent about the seal.', distractors: ['বাচাল', 'আবেগপ্রবণ', 'আক্রমণাত্মক'] },
  { word: 'vindicate', bangla: 'নির্দোষ', cefr: 'C2', pos: 'verb', example: 'The recovered memory crystal will vindicate him.', distractors: ['দোষী', 'সন্দেহ', 'অপমান'] },
  { word: 'ephemeral', bangla: 'ক্ষণস্থায়ী', cefr: 'C2', pos: 'adj', example: 'Cherry blossoms are admired because they are ephemeral.', distractors: ['চিরন্তন', 'ভারী', 'কঠিন'] },
  { word: 'perspicacious', bangla: 'সূক্ষ্মদর্শী', cefr: 'C2', pos: 'adj', example: 'Only a perspicacious detective noticed the forged wax.', distractors: ['অমনোযোগী', 'বিভ্রান্ত', 'সরলমনা'] },
  { word: 'equanimity', bangla: 'ধীরস্থিরতা', cefr: 'C2', pos: 'noun', example: 'She met the ambush with extraordinary equanimity.', distractors: ['আতঙ্ক', 'উত্তেজনা', 'অধৈর্য'] },
  { word: 'obfuscate', bangla: 'বিভ্রান্ত', cefr: 'C2', pos: 'verb', example: 'The minister spoke in riddles to obfuscate the truth.', distractors: ['স্পষ্ট', 'প্রকাশ', 'সংশোধন'] },
  { word: 'intransigent', bangla: 'অনমনীয়', cefr: 'C2', pos: 'adj', example: 'The emperor remained intransigent despite their pleas.', distractors: ['নমনীয়', 'সহানুভূতিশীল', 'উদার'] },
  { word: 'verisimilitude', bangla: 'সত্যসদৃশতা', cefr: 'C2', pos: 'noun', example: 'The illusion lacked true verisimilitude up close.', distractors: ['কল্পকাহিনি', 'বৈপরীত্য', 'অতিরঞ্জন'] },
  { word: 'sanguine', bangla: 'আশাবাদী', cefr: 'C2', pos: 'adj', example: 'Even surrounded, the commander sounded oddly sanguine.', distractors: ['নিরাশাবাদী', 'ক্রুদ্ধ', 'শঙ্কিত'] },
  { word: 'pellucid', bangla: 'প্রাঞ্জল', cefr: 'C2', pos: 'adj', example: 'Her closing explanation was remarkably pellucid.', distractors: ['ধোঁয়াটে', 'জটিল', 'কর্কশ'] },
  { word: 'mendacious', bangla: 'মিথ্যাবাদী', cefr: 'C2', pos: 'adj', example: 'His testimony turned out to be utterly mendacious.', distractors: ['সত্যনিষ্ঠ', 'সতর্ক', 'বিশ্বস্ত'] },
  { word: 'recalcitrant', bangla: 'অবাধ্য', cefr: 'C2', pos: 'adj', example: 'A recalcitrant spirit refused to obey the summoning.', distractors: ['অনুগত', 'সহযোগী', 'মসৃণ'] },
  { word: 'inexorable', bangla: 'অপ্রতিরোধ্য', cefr: 'C2', pos: 'adj', example: 'The inexorable march of winter sealed the valley.', distractors: ['নিয়ন্ত্রিত', 'মৃদু', 'অনিয়মিত'] },
  { word: 'magnanimous', bangla: 'মহানুভব', cefr: 'C2', pos: 'adj', example: 'He offered a magnanimous truce to his defeated rival.', distractors: ['সংকীর্ণমনা', 'প্রতিহিংসাপরায়ণ', 'স্বার্থপর'] },
  { word: 'soliloquy', bangla: 'স্বগতোক্তি', cefr: 'C2', pos: 'noun', example: 'His quiet soliloquy echoed across the empty throne room.', distractors: ['বিতর্ক', 'সংলাপ', 'ভাষণ'] },
];

/**
 * Audited anime, cinema, fantasy, thriller, documentary & literary subtitle lexicon.
 * Zero duplicates with VOCAB_BANK; every entry is strictly 1 single Bangla word and Oxford/cinema graded.
 */
export const EXTRA_SUBTITLE_WORDS: WordGloss[] = [
  // A2 — everyday narrative & anime basics
  { word: 'journey', bangla: 'যাত্রা', cefr: 'A2', pos: 'noun' },
  { word: 'arrive', bangla: 'পৌঁছানো', cefr: 'A2', pos: 'verb' },
  { word: 'quiet', bangla: 'নীরব', cefr: 'A2', pos: 'adj' },
  { word: 'remember', bangla: 'স্মরণ', cefr: 'A2', pos: 'verb' },
  { word: 'weather', bangla: 'আবহাওয়া', cefr: 'A2', pos: 'noun' },
  { word: 'bridge', bangla: 'সেতু', cefr: 'A2', pos: 'noun' },
  { word: 'heavy', bangla: 'ভারী', cefr: 'A2', pos: 'adj' },
  { word: 'follow', bangla: 'অনুসরণ', cefr: 'A2', pos: 'verb' },
  { word: 'careful', bangla: 'সতর্ক', cefr: 'A2', pos: 'adj' },
  { word: 'trust', bangla: 'বিশ্বাস', cefr: 'A2', pos: 'noun' },
  { word: 'narrow', bangla: 'সরু', cefr: 'A2', pos: 'adj' },
  { word: 'silence', bangla: 'নীরবতা', cefr: 'A2', pos: 'noun' },
  { word: 'purpose', bangla: 'উদ্দেশ্য', cefr: 'A2', pos: 'noun' },
  { word: 'attempt', bangla: 'প্রচেষ্টা', cefr: 'A2', pos: 'noun' },
  { word: 'urgent', bangla: 'জরুরি', cefr: 'A2', pos: 'adj' },
  { word: 'village', bangla: 'গ্রাম', cefr: 'A2', pos: 'noun' },
  { word: 'forest', bangla: 'অরণ্য', cefr: 'A2', pos: 'noun' },
  { word: 'prison', bangla: 'কারাগার', cefr: 'A2', pos: 'noun' },
  { word: 'mirror', bangla: 'আয়না', cefr: 'A2', pos: 'noun' },
  { word: 'island', bangla: 'দ্বীপ', cefr: 'A2', pos: 'noun' },
  { word: 'treasure', bangla: 'গুপ্তধন', cefr: 'A2', pos: 'noun' },
  { word: 'soldier', bangla: 'সৈন্য', cefr: 'A2', pos: 'noun' },
  { word: 'wound', bangla: 'ক্ষত', cefr: 'A2', pos: 'noun' },
  { word: 'forgive', bangla: 'ক্ষমা', cefr: 'A2', pos: 'verb' },
  { word: 'guilty', bangla: 'দোষী', cefr: 'A2', pos: 'adj' },
  { word: 'innocent', bangla: 'নির্দোষ', cefr: 'A2', pos: 'adj' },

  // B1 — core anime, fantasy, sci-fi & movie dialogue
  { word: 'shelter', bangla: 'আশ্রয়', cefr: 'B1', pos: 'noun' },
  { word: 'horizon', bangla: 'দিগন্ত', cefr: 'B1', pos: 'noun' },
  { word: 'predict', bangla: 'পূর্বাভাস', cefr: 'B1', pos: 'verb' },
  { word: 'vanish', bangla: 'অদৃশ্য', cefr: 'B1', pos: 'verb' },
  { word: 'burden', bangla: 'বোঝা', cefr: 'B1', pos: 'noun' },
  { word: 'reveal', bangla: 'প্রকাশ', cefr: 'B1', pos: 'verb' },
  { word: 'expedition', bangla: 'অভিযান', cefr: 'B1', pos: 'noun' },
  { word: 'emerge', bangla: 'আবির্ভাব', cefr: 'B1', pos: 'verb' },
  { word: 'interpret', bangla: 'ব্যাখ্যা', cefr: 'B1', pos: 'verb' },
  { word: 'anchor', bangla: 'নোঙর', cefr: 'B1', pos: 'noun' },
  { word: 'blizzard', bangla: 'তুষারঝড়', cefr: 'B1', pos: 'noun' },
  { word: 'summit', bangla: 'চূড়া', cefr: 'B1', pos: 'noun' },
  { word: 'essential', bangla: 'অপরিহার্য', cefr: 'B1', pos: 'adj' },
  { word: 'potential', bangla: 'সম্ভাবনা', cefr: 'B1', pos: 'noun' },
  { word: 'anxious', bangla: 'উদ্বিগ্ন', cefr: 'B1', pos: 'adj' },
  { word: 'ambitious', bangla: 'উচ্চাকাঙ্ক্ষী', cefr: 'B1', pos: 'adj' },
  { word: 'curse', bangla: 'অভিশাপ', cefr: 'B1', pos: 'noun' },
  { word: 'oath', bangla: 'শপথ', cefr: 'B1', pos: 'noun' },
  { word: 'ally', bangla: 'মিত্র', cefr: 'B1', pos: 'noun' },
  { word: 'rival', bangla: 'প্রতিদ্বন্দ্বী', cefr: 'B1', pos: 'noun' },
  { word: 'traitor', bangla: 'বিশ্বাসঘাতক', cefr: 'B1', pos: 'noun' },
  { word: 'warrior', bangla: 'যোদ্ধা', cefr: 'B1', pos: 'noun' },
  { word: 'kingdom', bangla: 'রাজ্য', cefr: 'B1', pos: 'noun' },
  { word: 'empire', bangla: 'সাম্রাজ্য', cefr: 'B1', pos: 'noun' },
  { word: 'throne', bangla: 'সিংহাসন', cefr: 'B1', pos: 'noun' },
  { word: 'prophecy', bangla: 'ভবিষ্যদ্বাণী', cefr: 'B1', pos: 'noun' },
  { word: 'ritual', bangla: 'অনুষ্ঠান', cefr: 'B1', pos: 'noun' },
  { word: 'barrier', bangla: 'প্রাচীর', cefr: 'B1', pos: 'noun' },
  { word: 'ambush', bangla: 'অতর্কিত', cefr: 'B1', pos: 'noun' },
  { word: 'retreat', bangla: 'পশ্চাদপসরণ', cefr: 'B1', pos: 'verb' },
  { word: 'rescue', bangla: 'উদ্ধার', cefr: 'B1', pos: 'verb' },
  { word: 'capture', bangla: 'বন্দী', cefr: 'B1', pos: 'verb' },
  { word: 'defeat', bangla: 'পরাজয়', cefr: 'B1', pos: 'noun' },
  { word: 'victory', bangla: 'বিজয়', cefr: 'B1', pos: 'noun' },
  { word: 'honor', bangla: 'সম্মান', cefr: 'B1', pos: 'noun' },
  { word: 'glory', bangla: 'গৌরব', cefr: 'B1', pos: 'noun' },
  { word: 'mercy', bangla: 'করুণা', cefr: 'B1', pos: 'noun' },
  { word: 'despair', bangla: 'হতাশা', cefr: 'B1', pos: 'noun' },
  { word: 'grief', bangla: 'শোক', cefr: 'B1', pos: 'noun' },
  { word: 'rage', bangla: 'ক্রোধ', cefr: 'B1', pos: 'noun' },
  { word: 'pride', bangla: 'গর্ব', cefr: 'B1', pos: 'noun' },
  { word: 'greed', bangla: 'লোভ', cefr: 'B1', pos: 'noun' },
  { word: 'envy', bangla: 'ঈর্ষা', cefr: 'B1', pos: 'noun' },
  { word: 'shame', bangla: 'লজ্জা', cefr: 'B1', pos: 'noun' },
  { word: 'regret', bangla: 'অনুশোচনা', cefr: 'B1', pos: 'noun' },
  { word: 'loyalty', bangla: 'আনুগত্য', cefr: 'B1', pos: 'noun' },
  { word: 'justice', bangla: 'ন্যায়বিচার', cefr: 'B1', pos: 'noun' },
  { word: 'chaos', bangla: 'বিশৃঙ্খলা', cefr: 'B1', pos: 'noun' },
  { word: 'fate', bangla: 'ভাগ্য', cefr: 'B1', pos: 'noun' },
  { word: 'legend', bangla: 'কিংবদন্তি', cefr: 'B1', pos: 'noun' },
  { word: 'myth', bangla: 'পৌরাণিক', cefr: 'B1', pos: 'noun' },
  { word: 'ruins', bangla: 'ধ্বংসাবশেষ', cefr: 'B1', pos: 'noun' },
  { word: 'shatter', bangla: 'চূর্ণ', cefr: 'B1', pos: 'verb' },
  { word: 'vanquish', bangla: 'পরাস্ত', cefr: 'C1', pos: 'verb' },
  { word: 'awaken', bangla: 'জাগ্রত', cefr: 'B1', pos: 'verb' },
  { word: 'tremble', bangla: 'কাঁপা', cefr: 'B1', pos: 'verb' },
  { word: 'flee', bangla: 'পালানো', cefr: 'B1', pos: 'verb' },
  { word: 'sworn', bangla: 'শপথবদ্ধ', cefr: 'B1', pos: 'adj' },
  { word: 'immortal', bangla: 'অমর', cefr: 'B1', pos: 'adj' },
  { word: 'mortal', bangla: 'মরণশীল', cefr: 'B1', pos: 'adj' },
  { word: 'sacred', bangla: 'পবিত্র', cefr: 'B1', pos: 'adj' },
  { word: 'cursed', bangla: 'অভিশপ্ত', cefr: 'B1', pos: 'adj' },
  { word: 'phantom', bangla: 'অশরীরী', cefr: 'B2', pos: 'noun' },

  // B2 — upper-intermediate cinema, anime & drama
  { word: 'altitude', bangla: 'উচ্চতা', cefr: 'B2', pos: 'noun' },
  { word: 'plausible', bangla: 'বিশ্বাসযোগ্য', cefr: 'B2', pos: 'adj' },
  { word: 'coherent', bangla: 'সুসংগত', cefr: 'B2', pos: 'adj' },
  { word: 'unanimous', bangla: 'সর্বসম্মত', cefr: 'B2', pos: 'adj' },
  { word: 'hypothesis', bangla: 'অনুমান', cefr: 'B2', pos: 'noun' },
  { word: 'protagonist', bangla: 'নায়ক', cefr: 'B2', pos: 'noun' },
  { word: 'antagonist', bangla: 'খলনায়ক', cefr: 'B2', pos: 'noun' },
  { word: 'catastrophic', bangla: 'বিপর্যয়কর', cefr: 'B2', pos: 'adj' },
  { word: 'avalanche', bangla: 'তুষারধস', cefr: 'B2', pos: 'noun' },
  { word: 'descent', bangla: 'অবতরণ', cefr: 'B2', pos: 'noun' },
  { word: 'ascent', bangla: 'আরোহণ', cefr: 'B2', pos: 'noun' },
  { word: 'ridge', bangla: 'পর্বতশিরা', cefr: 'B2', pos: 'noun' },
  { word: 'exhaustion', bangla: 'ক্লান্তি', cefr: 'B2', pos: 'noun' },
  { word: 'solitude', bangla: 'নির্জনতা', cefr: 'B2', pos: 'noun' },
  { word: 'atmospheric', bangla: 'বায়ুমণ্ডলীয়', cefr: 'B2', pos: 'adj' },
  { word: 'debris', bangla: 'ধ্বংসাবশেষ', cefr: 'B2', pos: 'noun' },
  { word: 'orbital', bangla: 'কক্ষপথীয়', cefr: 'B2', pos: 'adj' },
  { word: 'observatory', bangla: 'মানমন্দির', cefr: 'B2', pos: 'noun' },
  { word: 'testimony', bangla: 'সাক্ষ্য', cefr: 'B2', pos: 'noun' },
  { word: 'manuscript', bangla: 'পাণ্ডুলিপি', cefr: 'B2', pos: 'noun' },
  { word: 'forgery', bangla: 'জালিয়াতি', cefr: 'B2', pos: 'noun' },
  { word: 'allegation', bangla: 'অভিযোগ', cefr: 'B2', pos: 'noun' },
  { word: 'ledger', bangla: 'খতিয়ান', cefr: 'B2', pos: 'noun' },
  { word: 'momentum', bangla: 'গতিবেগ', cefr: 'B2', pos: 'noun' },
  { word: 'salvage', bangla: 'উদ্ধার', cefr: 'B2', pos: 'verb' },
  { word: 'deceptive', bangla: 'বিভ্রান্তিকর', cefr: 'B2', pos: 'adj' },
  { word: 'stamina', bangla: 'সহ্যশক্তি', cefr: 'B2', pos: 'noun' },
  { word: 'turbulence', bangla: 'অস্থিরতা', cefr: 'B2', pos: 'noun' },
  { word: 'conventional', bangla: 'প্রচলিত', cefr: 'B2', pos: 'adj' },
  { word: 'weaponry', bangla: 'অস্ত্রশস্ত্র', cefr: 'B2', pos: 'noun' },
  { word: 'immune', bangla: 'প্রতিরোধী', cefr: 'B2', pos: 'adj' },
  { word: 'dimension', bangla: 'মাত্রা', cefr: 'B2', pos: 'noun' },
  { word: 'portal', bangla: 'প্রবেশদ্বার', cefr: 'B2', pos: 'noun' },
  { word: 'artifact', bangla: 'নিদর্শন', cefr: 'B2', pos: 'noun' },
  { word: 'confront', bangla: 'মুখোমুখি', cefr: 'B2', pos: 'verb' },
  { word: 'deceive', bangla: 'প্রতারণা', cefr: 'B2', pos: 'verb' },
  { word: 'eliminate', bangla: 'নির্মূল', cefr: 'B2', pos: 'verb' },
  { word: 'accelerate', bangla: 'ত্বরান্বিত', cefr: 'B2', pos: 'verb' },
  { word: 'instinct', bangla: 'সহজাত', cefr: 'B2', pos: 'noun' },
  { word: 'arrogant', bangla: 'অহংকারী', cefr: 'B2', pos: 'adj' },
  { word: 'desperate', bangla: 'মরিয়া', cefr: 'B2', pos: 'adj' },
  { word: 'pathetic', bangla: 'করুণ', cefr: 'B2', pos: 'adj' },
  { word: 'dominant', bangla: 'প্রভাবশালী', cefr: 'B2', pos: 'adj' },
  { word: 'inferior', bangla: 'নিকৃষ্ট', cefr: 'B2', pos: 'adj' },
  { word: 'superior', bangla: 'শ্রেষ্ঠ', cefr: 'B2', pos: 'adj' },
  { word: 'immense', bangla: 'বিশাল', cefr: 'B2', pos: 'adj' },
  { word: 'absurd', bangla: 'অযৌক্তিক', cefr: 'B2', pos: 'adj' },
  { word: 'catastrophe', bangla: 'বিপর্যয়', cefr: 'B2', pos: 'noun' },
  { word: 'crucial', bangla: 'গুরুত্বপূর্ণ', cefr: 'B2', pos: 'adj' },
  { word: 'evaluate', bangla: 'মূল্যায়ন', cefr: 'B2', pos: 'verb' },
  { word: 'territory', bangla: 'অঞ্চল', cefr: 'B2', pos: 'noun' },
  { word: 'peculiar', bangla: 'অদ্ভুত', cefr: 'B2', pos: 'adj' },
  { word: 'bizarre', bangla: 'উদ্ভট', cefr: 'B2', pos: 'adj' },
  { word: 'authentic', bangla: 'খাঁটি', cefr: 'B2', pos: 'adj' },
  { word: 'substantial', bangla: 'যথেষ্ট', cefr: 'B2', pos: 'adj' },
  { word: 'abundant', bangla: 'প্রচুর', cefr: 'B2', pos: 'adj' },
  { word: 'adequate', bangla: 'পর্যাপ্ত', cefr: 'B2', pos: 'adj' },
  { word: 'sufficient', bangla: 'যথেষ্ট', cefr: 'B2', pos: 'adj' },
  { word: 'excessive', bangla: 'অতিরিক্ত', cefr: 'B2', pos: 'adj' },
  { word: 'drastic', bangla: 'কঠোর', cefr: 'B2', pos: 'adj' },
  { word: 'severe', bangla: 'তীব্র', cefr: 'B2', pos: 'adj' },
  { word: 'vague', bangla: 'অস্পষ্ট', cefr: 'B2', pos: 'adj' },
  { word: 'persistent', bangla: 'নাছোড়বান্দা', cefr: 'B2', pos: 'adj' },
  { word: 'deliberate', bangla: 'ইচ্ছাকৃত', cefr: 'B2', pos: 'adj' },
  { word: 'subsequent', bangla: 'পরবর্তী', cefr: 'B2', pos: 'adj' },
  { word: 'fundamental', bangla: 'মৌলিক', cefr: 'B2', pos: 'adj' },
  { word: 'distinct', bangla: 'স্বতন্ত্র', cefr: 'B2', pos: 'adj' },
  { word: 'diverse', bangla: 'বৈচিত্র্যময়', cefr: 'B2', pos: 'adj' },
  { word: 'sophisticated', bangla: 'উন্নত', cefr: 'B2', pos: 'adj' },
  { word: 'innovative', bangla: 'উদ্ভাবনী', cefr: 'B2', pos: 'adj' },
  { word: 'radical', bangla: 'আমূল', cefr: 'B2', pos: 'adj' },
  { word: 'naive', bangla: 'সরল', cefr: 'B2', pos: 'adj' },
  { word: 'skeptical', bangla: 'সন্দিহান', cefr: 'B2', pos: 'adj' },
  { word: 'indifferent', bangla: 'উদাসীন', cefr: 'B2', pos: 'adj' },
  { word: 'compassionate', bangla: 'সহানুভূতিশীল', cefr: 'B2', pos: 'adj' },
  { word: 'hostile', bangla: 'বৈরী', cefr: 'B2', pos: 'adj' },
  { word: 'fierce', bangla: 'হিংস্র', cefr: 'B2', pos: 'adj' },
  { word: 'brutal', bangla: 'নৃশংস', cefr: 'B2', pos: 'adj' },
  { word: 'vibrant', bangla: 'প্রাণবন্ত', cefr: 'B2', pos: 'adj' },
  { word: 'gloomy', bangla: 'বিষাদময়', cefr: 'B2', pos: 'adj' },
  { word: 'chaotic', bangla: 'বিশৃঙ্খল', cefr: 'B2', pos: 'adj' },
  { word: 'rational', bangla: 'যৌক্তিক', cefr: 'B2', pos: 'adj' },
  { word: 'credible', bangla: 'বিশ্বাসযোগ্য', cefr: 'B2', pos: 'adj' },
  { word: 'concise', bangla: 'সংক্ষিপ্ত', cefr: 'B2', pos: 'adj' },
  { word: 'tedious', bangla: 'ক্লান্তিকর', cefr: 'B2', pos: 'adj' },
  { word: 'overwhelming', bangla: 'অপ্রতিরোধ্য', cefr: 'B2', pos: 'adj' },
  { word: 'devastating', bangla: 'ধ্বংসাত্মক', cefr: 'B2', pos: 'adj' },
  { word: 'hazardous', bangla: 'বিপজ্জনক', cefr: 'B2', pos: 'adj' },
  { word: 'furious', bangla: 'ক্রুদ্ধ', cefr: 'B2', pos: 'adj' },
  { word: 'humiliated', bangla: 'অপমানিত', cefr: 'B2', pos: 'adj' },
  { word: 'astonished', bangla: 'বিস্মিত', cefr: 'B2', pos: 'adj' },
  { word: 'illusion', bangla: 'ভ্রম', cefr: 'B2', pos: 'noun' },
  { word: 'dilemma', bangla: 'দ্বিধা', cefr: 'B2', pos: 'noun' },
  { word: 'phenomenon', bangla: 'ঘটনা', cefr: 'B2', pos: 'noun' },
  { word: 'surrender', bangla: 'আত্মসমর্পণ', cefr: 'B2', pos: 'verb' },
  { word: 'summon', bangla: 'আহ্বান', cefr: 'B2', pos: 'verb' },
  { word: 'essence', bangla: 'সারমর্ম', cefr: 'B2', pos: 'noun' },
  { word: 'awakening', bangla: 'জাগরণ', cefr: 'B2', pos: 'noun' },
  { word: 'execution', bangla: 'মৃত্যুদণ্ড', cefr: 'B2', pos: 'noun' },
  { word: 'redemption', bangla: 'প্রায়শ্চিত্ত', cefr: 'B2', pos: 'noun' },
  { word: 'sanctuary', bangla: 'অভয়ারণ্য', cefr: 'B2', pos: 'noun' },
  { word: 'sovereign', bangla: 'সার্বভৌম', cefr: 'C1', pos: 'noun' },
  { word: 'faction', bangla: 'গোষ্ঠী', cefr: 'B2', pos: 'noun' },
  { word: 'siege', bangla: 'অবরোধ', cefr: 'B2', pos: 'noun' },
  { word: 'truce', bangla: 'যুদ্ধবিরতি', cefr: 'B2', pos: 'noun' },
  { word: 'vow', bangla: 'ব্রত', cefr: 'B2', pos: 'noun' },
  { word: 'pact', bangla: 'চুক্তি', cefr: 'B2', pos: 'noun' },
  { word: 'vessel', bangla: 'পাত্র', cefr: 'B2', pos: 'noun' },
  { word: 'abyss', bangla: 'অতল', cefr: 'B2', pos: 'noun' },
  { word: 'eclipse', bangla: 'গ্রহণ', cefr: 'B2', pos: 'noun' },
  { word: 'mirage', bangla: 'মরীচিকা', cefr: 'B2', pos: 'noun' },
  { word: 'intervene', bangla: 'হস্তক্ষেপ', cefr: 'B2', pos: 'verb' },
  { word: 'retaliate', bangla: 'প্রতিশোধ', cefr: 'C1', pos: 'verb' },

  // C1 — advanced tactical, sci-fi, legal & dramatic cinema
  { word: 'subvert', bangla: 'বিনাশ', cefr: 'C1', pos: 'verb' },
  { word: 'intricate', bangla: 'জটিল', cefr: 'C1', pos: 'adj' },
  { word: 'telemetry', bangla: 'টেলিমেট্রি', cefr: 'C1', pos: 'noun' },
  { word: 'hypothermia', bangla: 'হাইপোথার্মিয়া', cefr: 'C1', pos: 'noun' },
  { word: 'crevasse', bangla: 'ফাটল', cefr: 'C1', pos: 'noun' },
  { word: 'traverse', bangla: 'অতিক্রম', cefr: 'C1', pos: 'verb' },
  { word: 'luminosity', bangla: 'দীপ্তি', cefr: 'C1', pos: 'noun' },
  { word: 'ionosphere', bangla: 'আয়নমণ্ডল', cefr: 'C1', pos: 'noun' },
  { word: 'calibrate', bangla: 'সমন্বয়', cefr: 'C1', pos: 'verb' },
  { word: 'propulsion', bangla: 'চালিকাশক্তি', cefr: 'C1', pos: 'noun' },
  { word: 'magistrate', bangla: 'বিচারক', cefr: 'C1', pos: 'noun' },
  { word: 'archivist', bangla: 'নথিরক্ষক', cefr: 'C1', pos: 'noun' },
  { word: 'jurisdiction', bangla: 'এখতিয়ার', cefr: 'C1', pos: 'noun' },
  { word: 'omission', bangla: 'বিচ্যুতি', cefr: 'C1', pos: 'noun' },
  { word: 'dossier', bangla: 'নথিপত্র', cefr: 'C1', pos: 'noun' },
  { word: 'acquittal', bangla: 'খালাস', cefr: 'C1', pos: 'noun' },
  { word: 'deliberation', bangla: 'বিবেচনা', cefr: 'C1', pos: 'noun' },
  { word: 'remorseless', bangla: 'নির্মম', cefr: 'C1', pos: 'adj' },
  { word: 'unwavering', bangla: 'অটল', cefr: 'C1', pos: 'adj' },
  { word: 'forfeit', bangla: 'বাজেয়াপ্ত', cefr: 'C1', pos: 'verb' },
  { word: 'imminent', bangla: 'আসন্ন', cefr: 'C1', pos: 'adj' },
  { word: 'resonate', bangla: 'অনুরণন', cefr: 'C1', pos: 'verb' },
  { word: 'lucid', bangla: 'স্বচ্ছ', cefr: 'C1', pos: 'adj' },
  { word: 'stark', bangla: 'সুস্পষ্ট', cefr: 'C1', pos: 'adj' },
  { word: 'potent', bangla: 'শক্তিশালী', cefr: 'C1', pos: 'adj' },
  { word: 'precipice', bangla: 'খাদ', cefr: 'C1', pos: 'noun' },
  { word: 'vengeance', bangla: 'প্রতিশোধ', cefr: 'C1', pos: 'noun' },
  { word: 'oblivious', bangla: 'অসচেতন', cefr: 'C1', pos: 'adj' },
  { word: 'relentless', bangla: 'নিরলস', cefr: 'C1', pos: 'adj' },
  { word: 'revelation', bangla: 'উন্মোচন', cefr: 'C1', pos: 'noun' },
  { word: 'invincible', bangla: 'অজেয়', cefr: 'C1', pos: 'adj' },
  { word: 'ruthless', bangla: 'নির্মম', cefr: 'C1', pos: 'adj' },
  { word: 'merciless', bangla: 'নির্দয়', cefr: 'C1', pos: 'adj' },
  { word: 'ominous', bangla: 'অশুভ', cefr: 'C1', pos: 'adj' },
  { word: 'sinister', bangla: 'অশুভ', cefr: 'C1', pos: 'adj' },
  { word: 'notorious', bangla: 'কুখ্যাত', cefr: 'C1', pos: 'adj' },
  { word: 'profound', bangla: 'গভীর', cefr: 'C1', pos: 'adj' },
  { word: 'subtle', bangla: 'সূক্ষ্ম', cefr: 'C1', pos: 'adj' },
  { word: 'explicit', bangla: 'সুস্পষ্ট', cefr: 'C1', pos: 'adj' },
  { word: 'implicit', bangla: 'অন্তর্নিহিত', cefr: 'C1', pos: 'adj' },
  { word: 'arbitrary', bangla: 'খামখেয়ালী', cefr: 'C1', pos: 'adj' },
  { word: 'simultaneous', bangla: 'যুগপৎ', cefr: 'C1', pos: 'adj' },
  { word: 'trivial', bangla: 'তুচ্ছ', cefr: 'C1', pos: 'adj' },
  { word: 'optimal', bangla: 'সর্বোত্তম', cefr: 'C1', pos: 'adj' },
  { word: 'versatile', bangla: 'বহুমুখী', cefr: 'C1', pos: 'adj' },
  { word: 'susceptible', bangla: 'সংবেদনশীল', cefr: 'C1', pos: 'adj' },
  { word: 'elaborate', bangla: 'বিস্তারিত', cefr: 'C1', pos: 'adj' },
  { word: 'obsolete', bangla: 'অপ্রচলিত', cefr: 'C1', pos: 'adj' },
  { word: 'defiant', bangla: 'অবাধ্য', cefr: 'C1', pos: 'adj' },
  { word: 'cunning', bangla: 'ধূর্ত', cefr: 'C1', pos: 'adj' },
  { word: 'shrewd', bangla: 'চতুর', cefr: 'C1', pos: 'adj' },
  { word: 'cynical', bangla: 'সন্দেহপ্রবণ', cefr: 'C1', pos: 'adj' },
  { word: 'resolute', bangla: 'দৃঢ়প্রতিজ্ঞ', cefr: 'C1', pos: 'adj' },
  { word: 'vicious', bangla: 'হিংস্র', cefr: 'C1', pos: 'adj' },
  { word: 'diligent', bangla: 'পরিশ্রমী', cefr: 'C1', pos: 'adj' },
  { word: 'weary', bangla: 'ক্লান্ত', cefr: 'C1', pos: 'adj' },
  { word: 'serene', bangla: 'প্রশান্ত', cefr: 'C1', pos: 'adj' },
  { word: 'volatile', bangla: 'অস্থির', cefr: 'C1', pos: 'adj' },
  { word: 'erratic', bangla: 'অনিয়মিত', cefr: 'C1', pos: 'adj' },
  { word: 'dubious', bangla: 'সন্দেহজনক', cefr: 'C1', pos: 'adj' },
  { word: 'mediocre', bangla: 'মাঝারি', cefr: 'C1', pos: 'adj' },
  { word: 'mundane', bangla: 'একঘেয়ে', cefr: 'C1', pos: 'adj' },
  { word: 'uncanny', bangla: 'অলৌকিক', cefr: 'C1', pos: 'adj' },
  { word: 'enigmatic', bangla: 'রহস্যময়', cefr: 'C1', pos: 'adj' },
  { word: 'cryptic', bangla: 'রহস্যময়', cefr: 'C1', pos: 'adj' },
  { word: 'eloquent', bangla: 'বাগ্মী', cefr: 'C1', pos: 'adj' },
  { word: 'captivating', bangla: 'মনোমুগ্ধকর', cefr: 'C1', pos: 'adj' },
  { word: 'compelling', bangla: 'আকর্ষণীয়', cefr: 'C1', pos: 'adj' },
  { word: 'lethal', bangla: 'প্রাণঘাতী', cefr: 'C1', pos: 'adj' },
  { word: 'perilous', bangla: 'বিপজ্জনক', cefr: 'C1', pos: 'adj' },
  { word: 'precarious', bangla: 'অনিশ্চিত', cefr: 'C1', pos: 'adj' },
  { word: 'feeble', bangla: 'দুর্বল', cefr: 'C1', pos: 'adj' },
  { word: 'robust', bangla: 'মজবুত', cefr: 'C1', pos: 'adj' },
  { word: 'perpetual', bangla: 'চিরস্থায়ী', cefr: 'C1', pos: 'adj' },
  { word: 'transient', bangla: 'ক্ষণস্থায়ী', cefr: 'C1', pos: 'adj' },
  { word: 'incessant', bangla: 'বিরামহীন', cefr: 'C1', pos: 'adj' },
  { word: 'tenacious', bangla: 'দৃঢ়', cefr: 'C1', pos: 'adj' },
  { word: 'ferocious', bangla: 'হিংস্র', cefr: 'C1', pos: 'adj' },
  { word: 'menacing', bangla: 'ভীতিকর', cefr: 'C1', pos: 'adj' },
  { word: 'daunting', bangla: 'ভীতিপ্রদ', cefr: 'C1', pos: 'adj' },
  { word: 'atrocious', bangla: 'জঘন্য', cefr: 'C1', pos: 'adj' },
  { word: 'despicable', bangla: 'ঘৃণ্য', cefr: 'C1', pos: 'adj' },
  { word: 'wretched', bangla: 'হতভাগ্য', cefr: 'C1', pos: 'adj' },
  { word: 'melancholy', bangla: 'বিষাদ', cefr: 'C1', pos: 'noun' },
  { word: 'indignant', bangla: 'ক্ষুব্ধ', cefr: 'C1', pos: 'adj' },
  { word: 'resentful', bangla: 'ক্ষুব্ধ', cefr: 'C1', pos: 'adj' },
  { word: 'remorseful', bangla: 'অনুতপ্ত', cefr: 'C1', pos: 'adj' },
  { word: 'bewildered', bangla: 'হতভম্ব', cefr: 'C1', pos: 'adj' },
  { word: 'perplexed', bangla: 'বিভ্রান্ত', cefr: 'C1', pos: 'adj' },
  { word: 'baffled', bangla: 'হতবুদ্ধি', cefr: 'C1', pos: 'adj' },
  { word: 'vigilant', bangla: 'সতর্ক', cefr: 'C1', pos: 'adj' },
  { word: 'prudent', bangla: 'বিচক্ষণ', cefr: 'C1', pos: 'adj' },
  { word: 'impulsive', bangla: 'আবেগপ্রবণ', cefr: 'C1', pos: 'adj' },
  { word: 'negligent', bangla: 'অবহেলাকারী', cefr: 'C1', pos: 'adj' },
  { word: 'meticulous', bangla: 'খুঁতখুঁতে', cefr: 'C1', pos: 'adj' },
  { word: 'rigorous', bangla: 'কঠোর', cefr: 'C1', pos: 'adj' },
  { word: 'paradox', bangla: 'বিপরীতধর্মী', cefr: 'C1', pos: 'noun' },
  { word: 'slaughter', bangla: 'হত্যাযজ্ঞ', cefr: 'C1', pos: 'noun' },
  { word: 'annihilate', bangla: 'নিশ্চিহ্ন', cefr: 'C1', pos: 'verb' },
  { word: 'resonance', bangla: 'অনুরণন', cefr: 'C1', pos: 'noun' },
  { word: 'realm', bangla: 'রাজ্য', cefr: 'C1', pos: 'noun' },
  { word: 'remnant', bangla: 'অবশিষ্টাংশ', cefr: 'C1', pos: 'noun' },
  { word: 'transcend', bangla: 'অতিক্রম', cefr: 'C1', pos: 'verb' },
  { word: 'malevolent', bangla: 'বিদ্বেষপূর্ণ', cefr: 'C1', pos: 'adj' },
  { word: 'benevolent', bangla: 'দয়ালু', cefr: 'C1', pos: 'adj' },
  { word: 'omnipotent', bangla: 'সর্বশক্তিমান', cefr: 'C1', pos: 'adj' },
  { word: 'labyrinth', bangla: 'গোলকধাঁধা', cefr: 'C1', pos: 'noun' },
  { word: 'nemesis', bangla: 'চিরশত্রু', cefr: 'C1', pos: 'noun' },
  { word: 'usurp', bangla: 'দখল', cefr: 'C1', pos: 'verb' },
  { word: 'subjugate', bangla: 'বশীভূত', cefr: 'C1', pos: 'verb' },

  // C2 — mastery literary & philosophical cinema
  { word: 'perjury', bangla: 'মিথ্যাসাক্ষ্য', cefr: 'C2', pos: 'noun' },
  { word: 'subpoena', bangla: 'সমন', cefr: 'C2', pos: 'noun' },
  { word: 'irrevocable', bangla: 'অপরিবর্তনীয়', cefr: 'C2', pos: 'adj' },
  { word: 'heinous', bangla: 'জঘন্য', cefr: 'C2', pos: 'adj' },
  { word: 'poignant', bangla: 'মর্মস্পর্শী', cefr: 'C2', pos: 'adj' },
  { word: 'vindictive', bangla: 'প্রতিহিংসাপরায়ণ', cefr: 'C2', pos: 'adj' },
  { word: 'obliterate', bangla: 'নিশ্চিহ্ন', cefr: 'C2', pos: 'verb' },
  { word: 'pusillanimous', bangla: 'কাপুরুষোচিত', cefr: 'C2', pos: 'adj' },
  { word: 'evanescent', bangla: 'ক্ষীয়মাণ', cefr: 'C2', pos: 'adj' },
  { word: 'apocryphal', bangla: 'অপ্রামাণিক', cefr: 'C2', pos: 'adj' },
  { word: 'fastidious', bangla: 'খুঁতখুঁতে', cefr: 'C2', pos: 'adj' },
  { word: 'vicissitude', bangla: 'উত্থান-পতন', cefr: 'C2', pos: 'noun' },
  { word: 'trenchant', bangla: 'তীক্ষ্ণ', cefr: 'C2', pos: 'adj' },
  { word: 'laconic', bangla: 'সংক্ষিপ্ত', cefr: 'C2', pos: 'adj' },
  { word: 'quixotic', bangla: 'কল্পনাবিলাসী', cefr: 'C2', pos: 'adj' },
  { word: 'machination', bangla: 'চক্রান্ত', cefr: 'C2', pos: 'noun' },
  { word: 'apotheosis', bangla: 'চরমশিখর', cefr: 'C2', pos: 'noun' },
  { word: 'cataclysm', bangla: 'মহাপ্রলয়', cefr: 'C2', pos: 'noun' },
  { word: 'harbinger', bangla: 'অগ্রদূত', cefr: 'C2', pos: 'noun' },
  { word: 'zeitgeist', bangla: 'যুগধর্ম', cefr: 'C2', pos: 'noun' },
];

/**
 * Multi-word anime & cinema idioms and phrasal verbs.
 * Matched with a 3-word / 2-word longest-match window BEFORE single-word translation
 * so phrases get one coherent Bangla gloss instead of broken word-by-word translations.
 */
export interface PhraseGloss {
  phrase: string;
  bangla: string;
  cefr: CefrLevel;
  pos: 'phrase';
}

export const PHRASE_LEXICON: PhraseGloss[] = [
  // A2 — everyday spoken phrasal verbs
  { phrase: 'give up', bangla: 'হালছাড়া', cefr: 'A2', pos: 'phrase' },
  { phrase: 'hold on', bangla: 'দাঁড়াও', cefr: 'A2', pos: 'phrase' },
  { phrase: 'watch out', bangla: 'সাবধান', cefr: 'A2', pos: 'phrase' },
  { phrase: 'look out', bangla: 'সতর্ক', cefr: 'A2', pos: 'phrase' },
  { phrase: 'calm down', bangla: 'শান্ত', cefr: 'A2', pos: 'phrase' },
  { phrase: 'run away', bangla: 'পালানো', cefr: 'A2', pos: 'phrase' },
  { phrase: 'wake up', bangla: 'জাগা', cefr: 'A2', pos: 'phrase' },
  { phrase: 'find out', bangla: 'জানা', cefr: 'A2', pos: 'phrase' },
  { phrase: 'hang on', bangla: 'অপেক্ষা', cefr: 'A2', pos: 'phrase' },
  { phrase: 'grow up', bangla: 'বড়হওয়া', cefr: 'A2', pos: 'phrase' },
  { phrase: 'at last', bangla: 'অবশেষে', cefr: 'A2', pos: 'phrase' },
  { phrase: 'after all', bangla: 'সর্বোপরি', cefr: 'A2', pos: 'phrase' },

  // B1 — core anime & movie expressions
  { phrase: 'figure out', bangla: 'বোঝা', cefr: 'B1', pos: 'phrase' },
  { phrase: 'break down', bangla: 'ভেঙেপড়া', cefr: 'B1', pos: 'phrase' },
  { phrase: 'turn out', bangla: 'প্রমাণিত', cefr: 'B1', pos: 'phrase' },
  { phrase: 'end up', bangla: 'পরিণত', cefr: 'B1', pos: 'phrase' },
  { phrase: 'get away', bangla: 'পালানো', cefr: 'B1', pos: 'phrase' },
  { phrase: 'take over', bangla: 'দখল', cefr: 'B1', pos: 'phrase' },
  { phrase: 'run out', bangla: 'ফুরিয়ে', cefr: 'B1', pos: 'phrase' },
  { phrase: 'make sense', bangla: 'যৌক্তিক', cefr: 'B1', pos: 'phrase' },
  { phrase: 'on purpose', bangla: 'ইচ্ছাকৃত', cefr: 'B1', pos: 'phrase' },
  { phrase: 'in charge', bangla: 'দায়িত্বে', cefr: 'B1', pos: 'phrase' },
  { phrase: 'no matter', bangla: 'যাইহোক', cefr: 'B1', pos: 'phrase' },
  { phrase: 'catch up', bangla: 'ধরা', cefr: 'B1', pos: 'phrase' },
  { phrase: 'give in', bangla: 'হারমানা', cefr: 'B1', pos: 'phrase' },
  { phrase: 'back down', bangla: 'পিছুহটা', cefr: 'B1', pos: 'phrase' },
  { phrase: 'stand by', bangla: 'পাশেথাকা', cefr: 'B1', pos: 'phrase' },
  { phrase: 'pass out', bangla: 'অজ্ঞান', cefr: 'B1', pos: 'phrase' },
  { phrase: 'show off', bangla: 'দেখানো', cefr: 'B1', pos: 'phrase' },
  { phrase: 'knock out', bangla: 'অচেতন', cefr: 'B1', pos: 'phrase' },
  { phrase: 'blow up', bangla: 'বিস্ফোরণ', cefr: 'B1', pos: 'phrase' },
  { phrase: 'let down', bangla: 'হতাশ', cefr: 'B1', pos: 'phrase' },
  { phrase: 'mess up', bangla: 'পণ্ড', cefr: 'B1', pos: 'phrase' },
  { phrase: 'settle down', bangla: 'থিতু', cefr: 'B1', pos: 'phrase' },
  { phrase: 'speak up', bangla: 'মুখখোলা', cefr: 'B1', pos: 'phrase' },
  { phrase: 'step up', bangla: 'এগিয়েআসা', cefr: 'B1', pos: 'phrase' },
  { phrase: 'hold back', bangla: 'সংযত', cefr: 'B1', pos: 'phrase' },
  { phrase: 'carry on', bangla: 'চালিয়েযাওয়া', cefr: 'B1', pos: 'phrase' },
  { phrase: 'point out', bangla: 'নির্দেশ', cefr: 'B1', pos: 'phrase' },
  { phrase: 'by chance', bangla: 'হঠাৎ', cefr: 'B1', pos: 'phrase' },
  { phrase: 'for good', bangla: 'চিরতরে', cefr: 'B1', pos: 'phrase' },
  { phrase: 'in return', bangla: 'বিনিময়ে', cefr: 'B1', pos: 'phrase' },
  { phrase: 'fight back', bangla: 'প্রতিরোধ', cefr: 'B1', pos: 'phrase' },
  { phrase: 'shut down', bangla: 'বন্ধ', cefr: 'B1', pos: 'phrase' },
  { phrase: 'sooner or later', bangla: 'অবশ্যই', cefr: 'B1', pos: 'phrase' },
  { phrase: 'out of nowhere', bangla: 'আচমকা', cefr: 'B1', pos: 'phrase' },

  // B2 — dramatic cinema & thriller idioms
  { phrase: 'fall apart', bangla: 'ধ্বসেপড়া', cefr: 'B2', pos: 'phrase' },
  { phrase: 'pull off', bangla: 'সফল', cefr: 'B2', pos: 'phrase' },
  { phrase: 'at stake', bangla: 'ঝুঁকিতে', cefr: 'B2', pos: 'phrase' },
  { phrase: 'in vain', bangla: 'বৃথা', cefr: 'B2', pos: 'phrase' },
  { phrase: 'wipe out', bangla: 'নিশ্চিহ্ন', cefr: 'B2', pos: 'phrase' },
  { phrase: 'freak out', bangla: 'আতঙ্কিত', cefr: 'B2', pos: 'phrase' },
  { phrase: 'pay off', bangla: 'সার্থক', cefr: 'B2', pos: 'phrase' },
  { phrase: 'tear apart', bangla: 'ছিন্নভিন্ন', cefr: 'B2', pos: 'phrase' },
  { phrase: 'burn out', bangla: 'নিঃশেষ', cefr: 'B2', pos: 'phrase' },
  { phrase: 'fade away', bangla: 'মিলিয়েযাওয়া', cefr: 'B2', pos: 'phrase' },
  { phrase: 'come across', bangla: 'সাক্ষাৎ', cefr: 'B2', pos: 'phrase' },
  { phrase: 'put off', bangla: 'স্থগিত', cefr: 'B2', pos: 'phrase' },
  { phrase: 'break through', bangla: 'ভেদ', cefr: 'B2', pos: 'phrase' },
  { phrase: 'wear off', bangla: 'হ্রাস', cefr: 'B2', pos: 'phrase' },
  { phrase: 'lose track', bangla: 'বিচ্যুত', cefr: 'B2', pos: 'phrase' },
  { phrase: 'take advantage', bangla: 'সুযোগনেওয়া', cefr: 'B2', pos: 'phrase' },
  { phrase: 'at all costs', bangla: 'যেকোনোমূল্যে', cefr: 'B2', pos: 'phrase' },
  { phrase: 'on behalf of', bangla: 'পক্ষে', cefr: 'B2', pos: 'phrase' },
  { phrase: 'in the meantime', bangla: 'ইতিমধ্যে', cefr: 'B2', pos: 'phrase' },
  { phrase: 'bear in mind', bangla: 'স্মরণ', cefr: 'B2', pos: 'phrase' },
  { phrase: 'for the sake of', bangla: 'স্বার্থে', cefr: 'B2', pos: 'phrase' },
  { phrase: 'out of hand', bangla: 'নিয়ন্ত্রণহীন', cefr: 'B2', pos: 'phrase' },

  // C1 — elevated dramatic & literary expressions
  { phrase: 'by no means', bangla: 'কোনোভাবেইনা', cefr: 'C1', pos: 'phrase' },
  { phrase: 'zero in', bangla: 'লক্ষ্যস্থির', cefr: 'C1', pos: 'phrase' },
  { phrase: 'in cold blood', bangla: 'নির্মমভাবে', cefr: 'C1', pos: 'phrase' },
  { phrase: 'in hindsight', bangla: 'পশ্চাৎদৃষ্টিতে', cefr: 'C1', pos: 'phrase' },
  { phrase: 'turn the tide', bangla: 'মোড়ঘোরানো', cefr: 'C1', pos: 'phrase' },
  { phrase: 'bide time', bangla: 'সুযোগখোঁজা', cefr: 'C1', pos: 'phrase' },
  { phrase: 'under duress', bangla: 'চাপেপড়ে', cefr: 'C1', pos: 'phrase' },
];

export const PHRASE_MAP: Record<string, PhraseGloss> = {};
for (const p of PHRASE_LEXICON) {
  PHRASE_MAP[p.phrase.toLowerCase()] = p;
}

/**
 * Shared A1/A2 everyday stop-lexicon (~550 words).
 * Prevents everyday basics from ever triggering false dynamic B2 translations across Web, Extension, and Android.
 */
export const COMMON_EASY_WORDS: string[] = [
  'the','be','to','of','and','a','in','that','have','it','for','not','on','with','he','as','you',
  'do','at','this','but','his','by','from','they','we','say','her','she','or','an','will','my',
  'one','all','would','there','their','what','so','up','out','if','about','who','get','which',
  'go','me','when','make','can','like','time','no','just','him','know','take','people','into',
  'year','your','good','some','could','them','see','other','than','then','now','look','only',
  'come','its','over','think','also','back','after','use','two','how','our','work','first',
  'well','way','even','new','want','because','any','these','give','day','most','us','is','are',
  'was','were','been','being','has','had','does','did','done','doing','very','much','more',
  'less','here','where','why','still','should','must','might','may','never','always','often',
  'sometimes','again','before','around','through','between','under','above','below','while',
  'since','until','though','although','already','almost','enough','really','actually','maybe',
  'perhaps','right','wrong','true','false','sure','fine','great','nice','best','better','worse',
  'worst','big','small','large','little','long','short','high','low','old','young','fast',
  'slow','hard','easy','strong','weak','hot','cold','warm','cool','dark','light','bright',
  'clear','clean','dirty','full','empty','open','close','closed','near','far','left','front',
  'side','top','bottom','inside','outside','home','house','room','door','window','wall',
  'floor','table','chair','bed','book','page','word','name','number','part','place','world',
  'life','hand','head','face','eyes','eye','body','heart','mind','voice','sound','music','story',
  'movie','video','game','play','watch','listen','speak','talk','tell','told','said','asked',
  'ask','answer','help','need','needed','try','tried','find','found','keep','kept','leave',
  'turn','move','moved','start','started','stop','stopped','begin','began','end','wait',
  'hold','bring','brought','carry','send','sent','show','showed','hear','heard','feel','felt',
  'seem','become','became','call','called','live','lived','die','died','kill','killed','fight',
  'run','ran','walk','walked','sit','sat','stand','stood','sleep','eat','drink','buy','pay',
  'read','write','learn','study','teach','understand','understood','believe','mean','meant',
  'happen','happened','change','changed','create','build','break','broken','cut','hit','fall',
  'fell','pull','push','throw','catch','win','won','lose','lost','save','spend','grow','meet',
  'met','stay','visit','return','enter','reach','pass','check','choose','chose','pick','drop',
  'miss','forget','forgot','hope','wish','love','hate','fear','care','smile','laugh','cry',
  'looking','going','coming','getting','making','taking','saying','thinking','trying',
  'working','playing','waiting','running','talking','walking','using','giving','having','seeing',
  'nothing','something','anything','everything','someone','anyone','everyone','nobody',
  'everybody','myself','yourself','himself','herself','itself','ourselves','themselves','man',
  'men','woman','women','child','children','boy','girl','friend','family','father','mother',
  'brother','sister','king','queen','prince','princess','master','teacher','student','doctor',
  'hunter','player','team','group','power','magic','energy','skill','level','rank','boss',
  'monster','gate','guild','stone','crystal','weapon','sword','blade','fire','water','wind',
  'earth','blood','death','battle','attack','strike','shield','armor','shadow','spirit','soul',
  'human','humans','person','guys','guy','dude','thing','things','stuff','kind','sort','type',
  'matter','reason','fact','idea','plan','point','sense','case','line','form','state','order',
  'force','effect','result','system','class','school','city','town','country','nation','road',
  'street','building','office','money','price','cost','chance','luck','trouble','problem',
  'question','issue','truth','lie','secret','promise','mistake','memory','dream','future','past',
  'present','moment','second','minute','hour','today','tomorrow','yesterday','morning','night',
  'afternoon','evening','week','month','similar','different','same','another','certain','possible',
  'impossible','real','normal','common','simple','special','important','serious','dangerous',
  'safe','ready','free','busy','happy','sad','angry','scared','afraid','sorry','glad','tired',
  'sick','hurt','dead','alive','alone','together','pretty','quite','rather','too','else','both',
  'either','neither','each','every','several','many','few','least','whole','entire','single',
  'double','half','three','four','five','six','seven','eight','nine','ten','eleven','twelve',
  'twenty','thirty','forty','fifty','hundred','thousand','million','billion','breakfast','lunch',
  'dinner','coffee','tea','bread','meat','fruit','apple','food','kitchen','bedroom','bathroom',
  'hospital','station','airport','train','bus','car','ship','boat','plane','sky','sun','moon',
  'star','rain','snow','storm','cloud','tree','flower','grass','mountain','river','ocean','sea',
  'lake','beach','desert','animal','dog','cat','bird','horse','wolf','dragon','demon','angel',
  'god','ghost','hero','villain','knight','wizard','mage','witch','captain','general','chief',
  'leader','member','partner','guest','neighbor','stranger','parent','parents','uncle','aunt',
  'cousin','husband','wife','son','daughter','baby','kid','kids','hair','arm','leg','foot','feet',
  'finger','neck','shoulder','back','chest','stomach','skin','bone','tear','tears','breath',
  'clothes','shirt','coat','shoes','hat','ring','key','map','letter','note','sign','flag','gold',
  'silver','iron','steel','wood','glass','paper','cloth','black','white','red','blue','green',
  'yellow','brown','gray','grey','pink','purple','orange','cannot','couldnt','wouldnt','shouldnt',
  'dont','doesnt','didnt','isnt','arent','wasnt','werent','havent','hasnt','hadnt','wont','cant',
  'im','youre','hes','shes','theyre','ive','youve','weve','theyve','id','youd','hed','shed',
  'wed','theyd','ill','youll','hell','shell','theyll','thats','whats','whos','heres','theres',
  'lets','yes','okay','hello','please','thank','thanks','welcome','excuse','pardon','goodbye',
  'bye','morning','tonight','weekend','birthday','holiday','summer','winter','spring','autumn',
  'north','south','east','west','center','middle','corner','edge','circle','square','step','steps',
  'jump','climb','swim','fly','drive','ride','shoot','burn','freeze','heal','wake','rest','hide',
  'seek','chase','guard','lock','unlock','push','lift','throw','grab','touch','kiss','hug','wave',
  'nod','shake','shout','yell','scream','sing','dance','draw','paint','cook','wash','wear','count',
  'finish','agree','refuse','offer','accept','share','steal','borrow','lend','thank','apologize',
  'explain','describe','imagine','notice','realize','suppose','expect','wonder','guess','check',
  'solve','prove','cause','allow','avoid','prefer','enjoy','hate','miss','worry','hurry','relax',
  'suddenly','quickly','slowly','quietly','loudly','easily','simply','finally','exactly','mostly',
  'nearly','barely','hardly','probably','possibly','definitely','certainly','clearly','truly',
  'actually','basically','especially','obviously','seriously','honestly','luckily','sadly',
];

/**
 * Japanese anime romanizations, honorifics, RPG abbreviations, and casual English slang/filler.
 * Filtered cleanly out of live translation across Web, Extension, Userscript, and Android.
 */
export const ANIME_SLANG_SKIP_WORDS: string[] = [
  // Japanese anime honorifics & kinship
  'sensei','senpai','kouhai','kohai','kun','chan','sama','san','dono','oniichan','oneechan',
  'onii','onee','niisan','neesan','niichan','neechan','otousan','okaasan','ojiisan','obaasan',
  'aniki','anego','taichou','kaichou','buchou','shishou','oyaji','ojisan','obasan',
  // Common Japanese anime dialogue & tropes
  'baka','aho','nakama','kawaii','sugoi','kakkoi','kakkoii','nani','yare','kuso','chikusho',
  'shimatta','yamete','matte','chotto','daijoubu','daijobu','arigato','arigatou','gomen',
  'gomennasai','sumimasen','ohayo','ohayou','konnichiwa','konbanwa','sayonara','jaane',
  'itadakimasu','gochisousama','tadaima','okaeri','ittekimasu','itterasshai','ganbare',
  'ganbatte','tatakae','ikuzo','yosh','yoshi','hai','iie','uso','maji','honto','hontou',
  'souka','naruhodo','masaka','bakana','fuzakeruna','urusai','damare','korosu','shinde',
  'tasukete','onegai','yoroshiku','omedetou','kudasai','desu','masu','nanda','nandato',
  'dattebayo','ora','muda','wry','wryyy','ara','fufu','hehe','hahaha','ahahaha','ufufu',
  // Anime / manga genres, mechanics & gear
  'anime','manga','shonen','shounen','seinen','shojo','shoujo','isekai','mecha','chibi',
  'otaku','waifu','husbando','tsundere','yandere','kuudere','dandere','ecchi','harem','ova',
  'jutsu','ninjutsu','genjutsu','taijutsu','dojutsu','fuinjutsu','senjutsu','kekkei','genkai',
  'chakra','reiatsu','reiryoku','bankai','shikai','zanpakuto','hokage','kazekage','mizukage',
  'raikage','tsuchikage','shinobi','kunoichi','jonin','chunin','genin','anbu','akatsuki',
  'sharingan','byakugan','rinnegan','rasengan','chidori','kamehameha','saiyan','namekian',
  'shinigami','arrancar','espada','quincy','hashira','jinchuriki','bijuu','yokai','youkai',
  'kami','kamisama','oni','tengu','kitsune','kappa','ronin','samurai','shogun','daimyo',
  'katana','wakizashi','tanto','kunai','shuriken','dojo','bento','ramen','udon','soba',
  'mochi','dango','onigiri','sake','matcha','tatami','futon','kimono','yukata','hakama',
  'haori','shrine','torii','sakura','esper','mana','grimoire','alchemy','homunculus',
  'titan','ghoul','quirk','stand','nen','haki','logia','paramecia','zoan','nakama',
  // Casual English contractions, slang & spoken filler
  'gonna','wanna','gotta','kinda','sorta','dunno','outta','aint','cmon','lemme','gimme',
  'whatcha','watcha','gotcha','betcha','coulda','woulda','shoulda','musta','oughta','hafta',
  'yall','ya','yo','hey','hiya','sup','wassup','bruh','bro','bros','sis','nah','nope',
  'yep','yup','yeah','yea','yay','whoa','woah','whoops','oops','ugh','ughh','meh','hmm',
  'hmmm','huh','uh','uhh','um','umm','er','erm','ah','ahh','oh','ohh','ow','ouch','oof',
  'phew','psst','shh','shhh','tsk','bah','bleh','ew','eww','geez','jeez','gosh','darn',
  'damn','dammit','damnit','crap','heck','freakin','freaking','friggin','hella','legit',
  'sus','noob','newb','nerf','buff','hype','hyped','vibe','vibes','chill','chillin','folks',
  'fellas','homie','homies','pal','buddy','mate','sarge','prof','doc','wtf','omg','lmao',
  'lmfao','lol','rofl','smh','tbh','imo','imho','idk','fyi','brb','afk','gg','npc','rpg',
  'pvp','pve','xp','exp','hp','mp','dps','ok','okey','okie','aight','alright','whatevs',
];

/**
 * Irregular English inflections -> canonical root lemma so inflected forms inherit
 * the exact CEFR level of their base word instead of falling into unseen-word heuristics.
 */
export const IRREGULAR_LEMMAS: Record<string, string> = {
  fought: 'fight', swore: 'swear', sworn: 'swear', struck: 'strike', stricken: 'strike',
  forgave: 'forgive', forgiven: 'forgive', fled: 'flee', bound: 'bind', sought: 'seek',
  forbade: 'forbid', forbidden: 'forbidden', chose: 'choose', chosen: 'choose',
  spoke: 'speak', spoken: 'speak', stole: 'steal', stolen: 'steal', froze: 'freeze',
  frozen: 'freeze', broke: 'break', broken: 'break', drove: 'drive', driven: 'drive',
  rose: 'rise', risen: 'rise', fell: 'fall', fallen: 'fall', shook: 'shake', shaken: 'shake',
  hid: 'hide', hidden: 'hide', bit: 'bite', bitten: 'bite', tore: 'tear', torn: 'tear',
  wore: 'wear', worn: 'wear', bore: 'bear', borne: 'bear', dealt: 'deal', slept: 'sleep',
  swept: 'sweep', wept: 'weep', crept: 'creep', leapt: 'leap', knelt: 'kneel', felt: 'feel',
  kept: 'keep', meant: 'mean', burnt: 'burn', learnt: 'learn', dreamt: 'dream', clung: 'cling',
  flung: 'fling', stung: 'sting', strung: 'string', swung: 'swing', wrung: 'wring',
  slung: 'sling', sprang: 'spring', sprung: 'spring', shrank: 'shrink', shrunk: 'shrink',
  sank: 'sink', sunk: 'sink', stank: 'stink', drank: 'drink', drunk: 'drink', sang: 'sing',
  sung: 'sing', rang: 'ring', rung: 'ring', swam: 'swim', swum: 'swim', began: 'begin',
  begun: 'begin', caught: 'catch', taught: 'teach', bought: 'buy', brought: 'bring',
  thought: 'think', held: 'hold', beheld: 'behold', withheld: 'withhold', upheld: 'uphold',
  stood: 'stand', withstood: 'withstand', understood: 'understand', laid: 'lay', paid: 'pay',
  slew: 'slay', slain: 'slay', threw: 'throw', thrown: 'throw', blew: 'blow', blown: 'blow',
  grew: 'grow', grown: 'grow', knew: 'know', known: 'know', flew: 'fly', flown: 'fly',
  drew: 'draw', drawn: 'draw', withdrew: 'withdraw', withdrawn: 'withdraw',
  overcame: 'overcome', underwent: 'undergo', undergone: 'undergo', forsook: 'forsake',
  forsaken: 'forsake', awoke: 'awake', awoken: 'awake', bled: 'bleed', bred: 'breed',
  fed: 'feed', led: 'lead', misled: 'mislead', sped: 'speed', shone: 'shine', shot: 'shoot',
  found: 'find', ground: 'grind', wolves: 'wolf', knives: 'knife', lives: 'life',
  wives: 'wife', thieves: 'thief', leaves: 'leaf', halves: 'half', elves: 'elf',
  dwarves: 'dwarf', heroes: 'hero', echoes: 'echo', phenomena: 'phenomenon',
  criteria: 'criterion', analyses: 'analysis', crises: 'crisis', theses: 'thesis',
  hypotheses: 'hypothesis', anomalies: 'anomaly', tragedies: 'tragedy', prophecies: 'prophecy',
  conspiracies: 'conspiracy', strategies: 'strategy', authorities: 'authority',
  territories: 'territory', memories: 'memory', enemies: 'enemy', allies: 'ally',
  better: 'good', best: 'good', worse: 'bad', worst: 'bad', further: 'far', furthest: 'far',
  elder: 'old', eldest: 'old',
};

export const COMMON_EASY_SET = new Set<string>(COMMON_EASY_WORDS);
export const ANIME_SLANG_SKIP_SET = new Set<string>(ANIME_SLANG_SKIP_WORDS);

export const BASE_LEXICON: Record<string, WordGloss> = {};

for (const item of VOCAB_BANK) {
  BASE_LEXICON[item.word.toLowerCase()] = {
    word: item.word.toLowerCase(),
    bangla: item.bangla,
    cefr: item.cefr,
    pos: item.pos,
  };
}

for (const item of EXTRA_SUBTITLE_WORDS) {
  const key = item.word.toLowerCase();
  if (!BASE_LEXICON[key]) {
    BASE_LEXICON[key] = { ...item, word: key };
  }
}

export function getWordsByLevel(level: CefrLevel): VocabItem[] {
  return VOCAB_BANK.filter((w) => w.cefr === level);
}

/**
 * Generates ordered canonical lemma candidates for any raw English token:
 * handles possessives, irregular verbs/plurals, doubled-consonant -ed/-ing/-er/-est,
 * -ies/-ied/-ily, regular -ed/-ing/-s/-es/-ly, and derivational suffixes.
 */
export function getLemmaCandidates(rawWord: string): string[] {
  const clean = rawWord
    .replace(/(?:'s|’s)(?=[^a-zA-Z]*$)/i, '')
    .toLowerCase()
    .replace(/^[^a-z]+|[^a-z]+$/g, '');
  if (!clean || clean.length < 2) return [];

  const seen = new Set<string>();
  const add = (w: string) => {
    if (w && w.length >= 2 && !seen.has(w)) seen.add(w);
  };

  add(clean);
  if (IRREGULAR_LEMMAS[clean]) add(IRREGULAR_LEMMAS[clean]);

  // Plurals & 3rd-person singular
  if (clean.endsWith('ies') && clean.length > 4) add(clean.slice(0, -3) + 'y');
  if (clean.endsWith('ves') && clean.length > 4) {
    add(clean.slice(0, -3) + 'f');
    add(clean.slice(0, -3) + 'fe');
  }
  if (clean.endsWith('es') && clean.length > 4) add(clean.slice(0, -2));
  if (clean.endsWith('s') && clean.length > 3 && !clean.endsWith('ss')) {
    add(clean.slice(0, -1));
  }

  // Past tense & participles (-ied, -ed, doubled consonant like stopped -> stop)
  if (clean.endsWith('ied') && clean.length > 4) add(clean.slice(0, -3) + 'y');
  if (clean.endsWith('ed') && clean.length > 4) {
    const stem = clean.slice(0, -2);
    add(stem);
    add(clean.slice(0, -1));
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      add(stem.slice(0, -1));
    }
  }

  // Progressive (-ing, doubled consonant like running -> run, -ying -> -ie)
  if (clean.endsWith('ying') && clean.length > 5) add(clean.slice(0, -4) + 'ie');
  if (clean.endsWith('ing') && clean.length > 5) {
    const stem = clean.slice(0, -3);
    add(stem);
    add(stem + 'e');
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      add(stem.slice(0, -1));
    }
  }

  // Comparatives & superlatives (-ier/-iest, -er/-est, doubled consonant like bigger -> big)
  if (clean.endsWith('ier') && clean.length > 4) add(clean.slice(0, -3) + 'y');
  if (clean.endsWith('iest') && clean.length > 5) add(clean.slice(0, -4) + 'y');
  if (clean.endsWith('er') && clean.length > 4) {
    const stem = clean.slice(0, -2);
    add(stem);
    add(stem + 'e');
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      add(stem.slice(0, -1));
    }
  }
  if (clean.endsWith('est') && clean.length > 5) {
    const stem = clean.slice(0, -3);
    add(stem);
    add(stem + 'e');
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      add(stem.slice(0, -1));
    }
  }

  // Adverbs (-ily -> -y, -ly)
  if (clean.endsWith('ily') && clean.length > 5) add(clean.slice(0, -3) + 'y');
  if (clean.endsWith('ly') && clean.length > 4) {
    add(clean.slice(0, -2));
    add(clean.slice(0, -2) + 'e');
  }

  // Common derivational endings (-ness, -ment)
  if (clean.endsWith('iness') && clean.length > 6) add(clean.slice(0, -5) + 'y');
  if (clean.endsWith('ness') && clean.length > 6) add(clean.slice(0, -4));
  if (clean.endsWith('ment') && clean.length > 6) add(clean.slice(0, -4));

  // Check irregulars on any generated base too
  const list = Array.from(seen);
  for (const cand of list) {
    if (IRREGULAR_LEMMAS[cand] && !seen.has(IRREGULAR_LEMMAS[cand])) {
      seen.add(IRREGULAR_LEMMAS[cand]);
    }
  }

  return Array.from(seen);
}

/**
 * Returns true when a word (or its root lemma) is Japanese anime terminology,
 * casual slang/contraction, or a basic everyday stop-word that should not be
 * sent to unseen dynamic translation.
 */
export function isAnimeOrSlangNoise(rawWord: string): boolean {
  const cands = getLemmaCandidates(rawWord);
  for (const c of cands) {
    if (ANIME_SLANG_SKIP_SET.has(c)) return true;
  }
  return false;
}

export function isCommonEasyWord(rawWord: string): boolean {
  const cands = getLemmaCandidates(rawWord);
  for (const c of cands) {
    if (COMMON_EASY_SET.has(c)) return true;
  }
  return false;
}

/**
 * Smart CEFR classifier for unseen words (replaces blind hardcoded "B2" stamping!).
 * Checks curated BASE_LEXICON + everyday easy stop-list first, then scores root length
 * and academic/Latinate/Greek morphology safely AFTER lemmatization.
 */
export function estimateWordCefr(rawWord: string): CefrLevel {
  const cands = getLemmaCandidates(rawWord);
  if (cands.length === 0) return 'B1';

  for (const c of cands) {
    if (BASE_LEXICON[c]) return BASE_LEXICON[c].cefr;
  }
  for (const c of cands) {
    if (COMMON_EASY_SET.has(c)) return 'A1';
  }

  // Pick shortest plausible stem as the base for complexity estimation
  const base = cands.reduce((a, b) => (b.length < a.length && b.length >= 3 ? b : a), cands[0]);

  // High-tier C2 literary / Greek-Latinate rare morphology
  if (
    /^(pseudo|omni|circum|proto|quasi|equi|magn|pusill|verisimil|perspic)/.test(base) ||
    /(itude|acious|iloquy|escence|escent|ocracy|phobia|morph|scent|gogue|mancy)$/.test(base) ||
    base.length >= 13
  ) {
    return 'C2';
  }

  // C1 academic / abstract / tactical morphology
  if (
    /^(clandest|unpreced|corrobor|exacerb|reconcil|discrep|subjug|transcend|malevol|benevol|inter|counter|hyper|infra|ultra|retro|meta)/.test(
      base
    ) ||
    /(ology|cally|itious|aceous|aneous|escent|ulate|igate|icate|atory|itory|itude|uous|ious|eous)$/.test(
      base
    ) ||
    (base.length >= 10 && /(tion|sion|ment|ance|ence|ity|ism|ist|ize|ise|ate|ive|ary|ory)$/.test(base))
  ) {
    return 'C1';
  }

  // B2 upper-intermediate morphology or longer root
  if (
    base.length >= 8 ||
    /(tion|sion|ance|ence|ible|able|ous|ive|ity|ize|ise|ate|ward|ship)$/.test(base)
  ) {
    return 'B2';
  }

  // B1 intermediate dialogue length
  if (base.length >= 6) {
    return 'B1';
  }

  return 'A2';
}
