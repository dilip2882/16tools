import { defineTool } from "#/lib/tool";

export default defineTool({
  slug: "speech-to-text",
  category: "media",
  title: "Speech to Text: Transcribe Audio and Video",
  description:
    "Transcribe audio and video to text in your browser with Whisper, then download the transcript as TXT, SRT or WebVTT subtitles.",
  intro:
    "Turn a recording, interview, meeting or video into editable text with Whisper, an open-source speech recognition model that runs on your device. Pick English (fast) for English speech, or Any language to transcribe other languages and translate them into English, with optional timestamps for every segment.\n\nThe first time you choose a model it is downloaded from Hugging Face (about 39 MB or 73 MB) and cached by your browser. Your audio or video never leaves this device: it is decoded and transcribed here, and you can download the result as TXT, SRT or WebVTT.",
  keywords: [
    "speech to text",
    "transcribe audio",
    "audio to text",
    "video to text",
    "transcribe video",
    "whisper",
    "voice to text",
    "speech recognition",
    "srt generator",
    "automatic subtitles",
    "transcribe mp3",
    "speech transcription",
  ],
  related: [
    "media/subtitle-converter",
    "media/subtitle-sync-shifter",
    "media/extract-audio-from-video",
    "media/text-to-speech",
  ],
  flags: { heavy: true, needsWorker: true },
  howItWorks: [
    "Your browser decodes the file's audio, downmixes it to mono and resamples it to 16 kHz, then passes the samples to a background worker.",
    "Whisper runs in that worker, on WebGPU when the device supports it and on the CPU with WebAssembly otherwise. The first run fetches the model once from Hugging Face and caches it in the browser.",
    "Recordings longer than 30 seconds are cut into overlapping windows with a 5-second stride, and the pieces are joined into timestamped segments.",
    "The transcript can be shown with or without timestamps, copied, or downloaded as plain text, SubRip (.srt) or WebVTT (.vtt).",
  ],
  faq: [
    {
      q: "Is my audio or video uploaded?",
      a: "No. The file is decoded and transcribed inside this browser tab. The only network requests are the one-time download of the chosen Whisper model from Hugging Face and the ONNX runtime from jsDelivr, which contain no audio from your file.",
    },
    {
      q: "Which model should I choose?",
      a: "English (fast) is Whisper tiny.en, about 39 MB, and is quicker for English speech. Any language is Whisper base, about 73 MB, for other languages and for translating speech into English. Both are downloaded once and cached.",
    },
    {
      q: "Which audio and video formats work?",
      a: "MP3, WAV, M4A, OGG, FLAC and video files such as MP4 and WebM that your browser can decode. Support depends on the browser's own audio decoder; if a codec cannot be read, the tool tells you instead of guessing.",
    },
    {
      q: "Can I download subtitles with timestamps?",
      a: "Yes. Turn on Show timestamps to read the start time of each segment, and download the SRT or WebVTT file for a video player. The timings come from the model and are close, not frame-exact; use the subtitle sync shifter to correct them.",
    },
    {
      q: "How accurate is the transcription?",
      a: "Whisper tiny and base are compact models that work well on clear speech, but background noise, overlapping voices, strong accents and unusual names can cause mistakes. Pick the spoken language for better results.",
    },
  ],
  accepts: {
    kinds: ["audio/*", "video/*"],
    maxFiles: 1,
    action: "Transcribe audio",
    intent: "convert",
    relevance: 60,
    demoteWhen: ["undecodable"],
  },
  produces: { kinds: ["text/plain", "application/x-subrip", "text/vtt"] },
  limits: { maxInputBytes: 512 * 1024 * 1024, maxFiles: 1, warnBytes: 100 * 1024 * 1024 },
});
