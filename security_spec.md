# SubGloss Firestore Security Specification

## Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`/testResults/{resultId}`, `/vocab/{wordKey}`) belongs exclusively to `userId` and is readable/writable only by the verified authenticated user whose `request.auth.uid == userId`.
2. User profiles contain PII (`email`) and are never readable by any other authenticated user or unauthenticated caller.
3. Subcollection records (`testResults` and `vocab`) require the parent `/users/{userId}` document to exist on create and must store `userId == request.auth.uid`.
4. `testResults` are immutable historical snapshots once created (no client updates permitted).
5. All string fields enforce explicit `.size()` bounds and regex patterns synchronized verbatim with `firebase-blueprint.json`.
6. All timestamps (`createdAt`, `updatedAt`) are strictly bound to `request.time`.

## The Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/alice`.
2. Authenticated user `bob` reading PII profile `/users/alice`.
3. Authenticated user `alice` with `email_verified: false` creating `/users/alice`.
4. Shadow field injection: creating `/users/alice` with extra ghost key `isAdmin: true`.
5. Identity spoofing: `alice` creating `/users/alice` with `uid: "bob"`.
6. Path ID poisoning: creating `/users/alice/vocab/bad..id$%` or 500-char ID.
7. Value poisoning: updating `/users/alice` with `translationColor: "javascript:alert(1)"` or `translationFontSize: 999`.
8. Immutable field tampering: updating `createdAt` or `uid` on `/users/alice`.
9. Client timestamp spoofing: setting `updatedAt` to a past timestamp instead of `request.time`.
10. Orphaned subcollection write: creating `/users/alice/testResults/t1` before `/users/alice` exists.
11. Historical tampering: updating an existing `/users/alice/testResults/t1` to inflate `score`.
12. Unscoped query scraping: `bob` listing `/users/alice/vocab` or `/users/alice/testResults`.
