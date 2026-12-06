HEALTH TAB: LOGIC ONLY (no screens, no layout, no colours, no UI components).
Pure rules and calculations copied unchanged from My Personal Tracker:
 steps (counting, pace, milestones, going back), water (goal, queue, weather, live), medicines (doses, stock, refills, follow-up),
 walking/sitting reminders, habits, screen time, health measures + age-based standards + risk, health records, health check-in,
 health dashboard and summary, emergency card, family, doctor report, lab reports, daily goals.
Each file is plain JavaScript: data in, result out. A few files (marked *Notify / backup helpers they import) call phone features
and need the same Expo packages as the main app. tests/suites holds the matching tests for each rule.
