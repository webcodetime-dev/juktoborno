# Member app guide video

Scripts that made `JuktoBorno-member-app-guide.mp4` (Bangla, female voice, 1920x1080, about 6.5 minutes).
They work in /tmp/vid; demo data comes from `../shots.py` (copied to /tmp/vid/demo_data.py without its last line).

1. `script.py`: the narration, one line per picture (what is said, what is shown, what is highlighted).
2. `capture.py app web drawn`: phone screens of the member app with made-up data, the website, and drawn phone screens (`drawn/`).
3. `tts.py`: voice for each line (Microsoft Edge read-aloud voice bn-BD-NabanitaNeural through the edge-tts package).
4. `compose.py`: one 1920x1080 picture per line.
5. `render.py`: one MP4 per chapter with crossfades, joined, voice added.

To change one line: edit `script.py`, delete its `voice/NNN.mp3`, run `tts.py`, `compose.py NNN`, then `render.py --all`.
