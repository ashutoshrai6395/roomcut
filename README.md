# RoomCut
A browser-only pause editor for short-form voiceovers. No npm install, account or model keys.
Live demo: https://roomcut-voice-studio.largestork8.chatgpt.site/
Run python -m http.server 8000 in this directory. Open http://localhost:8000.
Run node test.cjs with Node 18+ to check the audio engine and simulated recorder.
Use HTTPS or localhost for microphone access. Recording support depends on browser and permissions.
Read guide.html for design choices, caveats, AI use and tests.

## Live walkthrough
1. Play Original and Edited. The sample has three long gaps.
2. Choose 10 s. Keep the final pause to trigger the over-target warning.
3. Release the pause and export. Import the WAV to check its duration.
4. Set a longer limit to verify that shorter takes are left alone.
5. For a live change, edit the data-limit and label of a preset in index.html and reload.

## Files
- index.html contains UI and defaults. app.js manages playback, previews and settings.
- audio.js measures mean-square energy, allocates cuts in integer samples and writes PCM.
- recorder.js handles MediaRecorder and releases tracks on stop or error.
- test.cjs contains repeatable checks. take.wav is the bundled synthetic sample.
- sample.py is optional. Regenerate on Linux using Python and FFmpeg with libflite.
- package.py rebuilds the source viewer and downloadable ZIP with Python 3.

## Development prompts (summarized)
Build a local voiceover pause editor for short videos. Give each cut a preview and a Keep control.
Check the assignment against the implementation. Improve it with direct recording and duration fitting.
No runtime prompt or AI service. OpenAI Codex assisted design, implementation, testing and documentation.

## Filler review
Load the “umm” example. Listen, remove the suggested sound and compare Edited with Original. Undo to restore it. Only short isolated sounds are suggested. Use original seconds to mark other ranges. Manual cuts are applied before calculating the remaining duration budget.
