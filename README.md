# FITlab — A treadmill FIT editor for runners.

**🇺🇸 English** · [🇨🇳 简体中文](README.zh-CN.md)

Edit treadmill FIT files directly in your browser. Free, private, and offline-ready. 👇

🔗 [chenjking.github.io/FITlab/](https://chenjking.github.io/FITlab/)

Correct a treadmill run using the speed you actually ran. FITlab updates pace, distance and step length for the reps you choose, keeps recovery laps intact and lets you log blood lactate after each effort.

Your FIT files stay on your device. For offline use, [download the editor](https://github.com/ChenJKing/FITlab/raw/refs/heads/main/FITlab.html) and open `FITlab.html` in Chrome. No installation or account is required.

On first use, FITlab opens in Simplified Chinese if your browser language is Chinese, and in English otherwise. The button beside **Help** switches languages and remembers your preference.

## Device Compatibility

FITlab works with standard FIT activity files and is designed to be device-independent.

Compatible devices may include Garmin, COROS, Suunto, and other fitness watches that support FIT export.

Compatibility may vary depending on how each device records laps and intervals. Contributions and sample FIT files are welcome.

## Edit a run

1. **Import** one or more single-run `.fit` files. Pick a run from the activity list. Click the chart to jump to the corresponding row.
2. **Enter speed or pace.** Type `12.5` km/h to get `4:48` per km, or enter pace as `4:30`, `430` or `4′30″`. Press Enter or leave the field to apply a row edit. Clear either field to restore the original pace.
3. **Add lactate if measured.** Enter mmol/L with up to two decimal places. Purple dots mark readings on the chart. Leave the field blank to omit a reading.
4. **Export FIT** to save a copy. The menu next to it exports the current view as CSV. Apply or clear any pending rep range before exporting. The original file stays intact.

## Edit fast reps in batches

For an eight-rep progression, enter each range and speed in the **Reps** bar. Check the highlighted rows and distance preview, then apply each range once.

| Fast reps | Speed | Pace per km |
| --- | ---: | ---: |
| 1–3 | 13 km/h | 4:37 |
| 4–6 | 13.5 km/h | 4:27 |
| 7–8 | 14 km/h | 4:17 |

Rep numbers count only fast efforts, including both ends of the range. Recovery is hidden by default and still counts toward the total. **Show recovery** reveals it. **More edits** accepts nonconsecutive rep numbers such as `1,3,5-7`. With recovery visible, you can also target table rows explicitly.

An interval edit applies to every original lap in the selected reps. Lactate readings stay in place. Undo reverses one batch at a time, even after switching runs. Reloading clears undo history but keeps saved edits.

## How FITlab handles your data

- **Grouping.** The Intervals view requires at least two explicit FIT interval splits with lap indices and counts covering all laps without gaps or overlaps. Otherwise FITlab shows the original laps, or the whole run if there are no laps. Both views share edits.
- **Categories.** Recovery markers and repeated pace changes can suggest intervals for filtering only. Runs are classified as **Intervals** or **Continuous run**, regardless of distance or duration. Change the category beside the activity title without altering the FIT sport or lap structure.
- **Distance.** Speed accepts up to two decimals above 0 and up to 60 km/h. Calculations use unrounded pace and timer time. Each lap rounds to the nearest centimetre before summing. Edited samples use constant speed outside pauses. Later distances shift accordingly. Timestamps, heart rate, cadence and GPS coordinates are preserved. Training load and calories are unchanged. Apps using GPS may report a different distance.
- **Step length.** Speed in km/h × 1,000 ÷ 60 ÷ cadence in steps per minute gives metres per step. At 13.5 km/h and 180 steps/min, each step covers 1.25 m. FITlab updates `step_length` for changed samples and `avg_step_length` for affected summaries. It uses unrounded cadence, estimating missing lap averages from timed samples when possible. Unchanged speeds, pauses, invalid cadence and out-of-range results retain their original values.
- **Lactate.** FITlab writes a Blood Lactate developer field to the last lap of a rep, the selected raw lap, or the session when there are no laps. Some apps hide developer fields. Reimport the file or export CSV from **Laps** to review all readings.
- **Local storage.** Imported runs and edits live in IndexedDB. The website and offline file have separate libraries. Browsers and file paths can also have separate storage. Export backups before switching or clearing browser data. Removing a run deletes only its local copy and draft.

FITlab supports single-session running activities. Multisport activities, concatenated files and damaged files are unsupported. Pace editing is unavailable for files using `compressed_speed_distance`.

## Build and test

Use Node.js to build the offline editor and the GitHub Pages entry point from the same source. The build and core tests require no installed packages.

```sh
node build.mjs
node --test tests/core.cjs
```

The build writes `FITlab.html` and `docs/index.html`. With Chrome and Playwright installed, run `node tests/ui.cjs` to test both languages, editing, export and undo in an isolated browser. Set `PLAYWRIGHT_PATH` if the module is installed elsewhere.

For an independent check, pass the [Garmin FIT JavaScript SDK](https://github.com/garmin/fit-javascript-sdk) entry point and optionally a directory of local running files. Sample files are processed in memory.

```sh
node tests/verify.mjs /path/to/garmin-sdk/src/index.js /path/to/fit-samples
```
