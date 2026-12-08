import AppKit
import Vision

// Require a real onboarding control. The splash and recovery screens cannot pass this check.
let imageURL = URL(fileURLWithPath: CommandLine.arguments[1])
let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
try VNImageRequestHandler(url: imageURL).perform([request])
let words = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string.lowercased() }.joined(separator: " ")
let welcome = words.contains("personalise your experience") || words.contains("already have an account")
exit(welcome ? 0 : 1)
