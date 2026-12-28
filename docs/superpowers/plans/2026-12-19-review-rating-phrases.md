# Implement rotating review phrases

1. Check the review card's show and movie callers and run its existing tests, including the share and accessibility tests.
2. Add failing card tests for revisiting a score, the Absolute cinema reaction, failed saves and existing same-score behavior.
3. Add the approved phrase pools in `client-mobile/lib/reviewShare.ts`. Keep the default verdict available for loaded reviews and share images.
4. Pick the phrase when a rating changes in `RatingReviewCard`. Keep the score and phrase history in one local state update, and restore that state on failure. Render the reaction in the shared light and dark verdict content.
5. Check all ten pools, run the mobile typecheck and full Jest suite, review the diff and log verification in the four project documents.
