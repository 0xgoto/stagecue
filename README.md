# Stagecue

Stagecue is a browser-based video player for live product demos. Save a named demo for each product, prepare cues for its clips, and share a separate audience window while you keep the controls on your own screen.

## Quick start

You’ll need Python 3 and a desktop browser. Chrome is the tested browser. Stagecue uses plain HTML, CSS, and JavaScript, with no package installation or build step.

From the project directory, start the local server:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Leave the server running and open [http://127.0.0.1:8000/](http://127.0.0.1:8000/) in Chrome on the same computer. Choose **Add clips** and select one or more local files. H.264 MP4 and WebM are good starting formats.

## Run a demo

1. Arrange the clips with the up and down arrows in **Demo clips**. Select a clip, then choose **Add cue** to set an action for that clip. Enter a time such as `02:15` or use the clock button to capture the current playhead.
2. Rehearse in **Video preview**. The cue sheet and timeline let you jump directly to a cue. The player shows the next automatic cue and any cue currently in effect.
3. Select **Open audience window**. It opens paused at your current position. Move it to a second display or share that window in your meeting app.
4. Start and control playback in the presenter window. The silent **Audience preview** shows the shared window’s video while audio plays in the audience window. Playback advances through the clips in order. You can also select a different clip during the demo. If Chrome asks for a click in the audience window, select **Start playback** there. Press **F** in that window to toggle fullscreen.

| Cue | Playback behavior |
| --- | --- |
| **Jump point** | Select it to seek directly to a named timestamp. The current play or pause state is preserved. |
| **Pause** | Pause automatically when playback reaches the timestamp. Resume when you’re ready to continue. |
| **Speed up** | Play a range at 1.25×, 1.5×, 2×, 2.5×, 3×, or 4×, then return to the selected playback speed. |
| **Skip** | Jump to the end of the range. If a pause cue is at the landing point, stop there. |
| **Replace section** | Play another clip in the same demo, then return to the end of the selected range in the original video. |

### Group cues into parts

Select **Add part** in a clip’s cue sheet and name it, for example **Intro** or **Wrap-up**. Use the plus button on the part to add a cue directly, or edit an existing cue and choose a **Part**. Select the part heading to expand or collapse its cues. Collapsed cues still run during playback and stay available on the timeline. If you remove a part, its cues move to **Ungrouped**.

Use the play button beside a part to run its first cue, even when the part is collapsed. A pause cue stops at its timestamp, while a skip or replacement runs its configured action. The single-skip buttons beside Play step through cues. The outer double-skip buttons jump to the first cue of the adjacent nonempty part. Previous is on the left and Next is on the right.

Use the arrows beside a clip cue to move it up or down within its part or the Ungrouped list. The Cue buttons and J/K follow the cue sheet order. Use Previous in the first two seconds of a cue to jump to the preceding cue. After two seconds, Previous restarts the current cue. Automatic actions still fire at their timestamps during continuous playback.

### Replace part of a walkthrough

Add both videos to the demo and select the full walkthrough. Add a **Replace section** cue, set the start and end times of the feature in the full walkthrough, then select the **Replacement clip**.

The alternate plays when playback reaches the range, when you select the replacement cue, or when you select a jump point inside that range. When the alternate ends, playback returns to the **End** timestamp in the full walkthrough. Clips linked as replacements are skipped in the normal playlist order. You can still select one directly to preview it.

Use **Replacement in** and **Replacement out** to play an excerpt from a longer alternate file. These times refer to the alternate clip. Leave either field blank to use the corresponding beginning or end. During a presentation, Stagecue prepares the next planned replacement or clip while the current clip plays. It holds the outgoing frame until the incoming frame is ready.

### Run different flows from the same clips

Use **Duplicate flow** to create an independent cue sheet and playlist for another audience. Switch using **Flow** before opening the audience window. Each flow has its own cues, parts and clip order. The playlist button on a clip includes or omits that clip for the selected flow. You can still preview omitted clips and use them in replacement cues.

### Play a sequence from multiple clips

Select **Add sequence** under **Sequence cues**. Give it a label and add segments, choosing the clip and in/out times for each one. Order the segments with the arrow buttons, then play the sequence from its row. Stagecue plays those ranges in order and stops after the last segment. The sequence belongs to the selected flow. Clip cues apply during ordinary clip playback.

Use the arrows on a sequence row to move it up or down in the selected flow. During a sequence, the Cue buttons and J/K step through that order. Previous moves to the preceding sequence during the first two seconds and restarts the current sequence after that. Stagecue saves the order with the demo.

To try this, import [the Northstar demo](examples/stagecue-flow-demo.stagecue.json). Stagecue connects the bundled [main walkthrough](examples/stagecue-sample.mp4) and [alternate recording](examples/stagecue-alternate.mp4) automatically. Select **Executive** or **Engineering** and play its sequence. Both use the same two videos with different ranges.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play or pause in the presenter window |
| `←` / `→` | Seek backward or forward 5 seconds |
| `J` / `K` | Jump to the previous or next cue |
| `F` | Toggle fullscreen in the audience window |

## Save and share demos

Use **New demo** to create a separate demo for another product. **Saved demos** switches between them, and the pencil and trash buttons rename or delete the selected demo. Close the audience window before switching demos.

Stagecue autosaves each demo’s clip order and cues in your browser. Keep using the same browser and address to find them again. After a page reload, use **Add clips** to reconnect the selected demo’s original files, or select a clip to reconnect it individually. If playback reaches a clip whose file is missing, it stops and identifies the file you need.

To move a demo to another computer, select it and use **Export cues**. Transfer the JSON file plus the original video files. **Import cues** adds the JSON as a separate saved demo. The JSON contains the demo name, clip order, cue definitions, and basic video metadata. Stagecue plays videos from your device without uploading them. Existing single-video cue sheets still import.

## Hosting and troubleshooting

- **Static hosting.** Serve the project files as-is, with `index.html` and `audience.html` available on the same origin. Stagecue has no application backend.
- **The local address won’t open.** Check that the server command is still running and open the address on the computer running it. If port 8000 is in use, replace it in both the command and the URL.
- **The audience window won’t open.** Allow pop-ups for the app’s address in Chrome, then try again.
- **The video won’t play.** The file’s codec may be unsupported by your browser. Try an H.264 MP4 or WebM.
