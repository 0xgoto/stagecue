# Stagecue

Stagecue is a browser-based video player for live product demos. Prepare a cue sheet for a recorded walkthrough, rehearse it, and share a separate audience window while you keep the playback controls and cues on your own screen.

## Quick start

You’ll need Python 3 and a desktop browser. Chrome is the tested browser. Stagecue uses plain HTML, CSS, and JavaScript, with no package installation or build step.

From the project directory, start the local server:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Leave the server running and open [http://127.0.0.1:8000/](http://127.0.0.1:8000/) in Chrome on the same computer. Choose **Open video** and select a local file. H.264 MP4 and WebM are good starting formats.

## Run a demo

1. Select **Add cue**, give it a label, and choose an action. Enter a time such as `02:15` or use the clock button to capture the current playhead.
2. Rehearse in **Video preview**. The cue sheet and timeline let you jump directly to a cue. The player shows the next automatic cue and any cue currently in effect.
3. Select **Open audience window**. It opens paused at your current position. Move it to a second display or share that window in your meeting app.
4. Start and control playback in the presenter window. If Chrome asks for a click in the audience window, select **Start playback** there once. Press **F** in that window to toggle fullscreen.

| Cue | Playback behavior |
| --- | --- |
| **Jump point** | Select it to seek directly to a named timestamp. The current play or pause state is preserved. |
| **Pause** | Pause automatically when playback reaches the timestamp. Resume when you’re ready to continue. |
| **Speed up** | Play a range at 1.25×, 1.5×, or 2×, then return to the selected playback speed. |
| **Skip** | Jump to the end of the range. If a pause cue is at the landing point, stop there. |

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play or pause in the presenter window |
| `←` / `→` | Seek backward or forward 5 seconds |
| `J` / `K` | Jump to the previous or next named jump point |
| `F` | Toggle fullscreen in the audience window |

## Save and share cue sheets

Stagecue autosaves the current cue sheet in your browser. Keep using the same browser and address to find it again. When reopening the app, select the matching video to reconnect the sheet.

To move a walkthrough to another computer, select **Export cues** and transfer both the JSON file and the original video. On the other computer, select **Import cues**, then open the matching video. The JSON contains cue definitions and basic video metadata. Stagecue plays the video from your device without uploading it.

## Hosting and troubleshooting

- **Static hosting.** Serve the project files as-is, with `index.html` and `audience.html` available on the same origin. Stagecue has no application backend.
- **The local address won’t open.** Check that the server command is still running and open the address on the computer running it. If port 8000 is in use, replace it in both the command and the URL.
- **The audience window won’t open.** Allow pop-ups for the app’s address in Chrome, then try again.
- **The video won’t play.** The file’s codec may be unsupported by your browser. Try an H.264 MP4 or WebM.
