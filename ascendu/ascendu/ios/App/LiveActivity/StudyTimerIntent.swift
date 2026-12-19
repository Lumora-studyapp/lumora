import AppIntents

@available(iOS 17.0, *)
struct StudyTimerIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Pause or resume study timer"
    static var openAppWhenRun = false

    @Parameter(title: "Session") var sessionId: String
    @Parameter(title: "Timer revision") var token: String
    @Parameter(title: "Resume") var resume: Bool

    init() {}

    init(sessionId: String, token: String, resume: Bool) {
        self.sessionId = sessionId
        self.token = token
        self.resume = resume
    }

    func perform() async throws -> some IntentResult {
        // LiveActivityIntent performs in the host app. Both targets declare its metadata.
        #if !LUMORA_WIDGET
        await StudyTimerActivityHost.shared.control(sessionId: sessionId, token: token, resume: resume)
        #endif
        return .result()
    }
}
