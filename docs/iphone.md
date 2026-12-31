# Steps and sleep from an iPhone

Two shortcuts that read Apple Health and send the last 7 days to Pillar. They need no extra app.

**What was tried:** both, in the iPhone simulator with iOS 17.5 and invented data. Not yet: a real iPhone or Apple Watch,
and running them automatically. Compare the first days with the Health app.

## How they behave

- They send the total of a day with `set`, so you can run them as often as you like. Nothing is counted twice.
- A day that was missed is filled in the next time, for up to 7 days. After that, type it yourself.
- **A number you corrected in Pillar is replaced** by the one from Health while that day is among the last 7.
- A day without data is left out. It isn't sent as 0.
- A night counts for the day you wake up: all sleep that starts between 6 PM and 6 PM the next day, naps included.
- If the phone can't reach Pillar, nothing is saved, and the next run tries again.
- Days follow the phone's time zone. It should be the same as yours in Pillar's Settings.

## Before you start

1. In Pillar, make a daily habit "Steps" with the unit `steps`, and one "Sleep" with the unit `hours`. Open each from
   Trackers: the number at the end of the address is its `id`. Days before the habit began aren't saved, so a
   new habit starts with today.
2. In Settings, "Access keys", make a key that can only **read and log habits and goals**. Use it for nothing else, and don't share
   the shortcuts, because the key is inside them.
3. Connect the phone to Pillar, for example with Tailscale.

## Steps

In the Shortcuts app, make a new shortcut with these actions:

1. **Find Health Samples**, where **Type** is **Steps** and **Start Date** is in the last **7 days**. Set **Group by** to
   **Day**. Then turn **Fill Missing off**: it turns itself on, and sends a 0 for days without data.
2. **Repeat with Each**, with **Health Samples**. Inside it:
   1. **Format Date**, with **Repeat Item**. Tap it and choose **Start Date**. Set the format to **Custom**: `yyyy-MM-dd`.
   2. **Round Number**, with **Repeat Item**, to the **Ones Place**. Tap the item and choose **Value**. With a watch, Health
      can have parts of a step.
   3. **Get Contents of URL**, with your address followed by `/api/log/amount`. Open its details and set:
      - **Method:** POST
      - **Headers:** `Authorization` with the text `Bearer`, a space and your key
      - **Request Body:** JSON, with `tracker` (Number, the `id`), `day` (Text, **Formatted Date**) and `set` (Number,
        **Rounded Number**)

Run it once and choose **Always Allow** each time it asks. Then look at the habit in Pillar.

## Sleep

This one is longer, because the filter for dates in Health ignores the time, so it would cut a night in two at midnight.
Adding 6 hours to each piece of sleep moves everything after 6 PM to the next day.

Several results are called "Adjusted Date". To get the right one, choose **Select Variable** and tap the result below the
action you mean. Then tap it where you used it and give it a **Variable Name**, as below.

1. **Date**, with **Specified Date** and the text `tomorrow`.
2. **Repeat** 7 times. Inside it:
   1. **Adjust Date**: subtract **Repeat Index** days from **Date**. Name it `Day`.
   2. **Format Date**, with `Day` and the custom format `yyyy-MM-dd`. Name it `Day text`.
   3. **Adjust Date**: subtract 1 day from `Day`. Name it `From`.
   4. **Adjust Date**: add 1 day to `Day`. Name it `To`.
   5. **Find Health Samples**, where all of these are true:
      - **Type** is **Sleep**
      - **Start Date** is between `From` and `To`
      - **Value** is not `Awake`
      - **Value** is not `In Bed`
   6. **Repeat with Each**, with **Health Samples**. Inside it:
      1. **Adjust Date**: add 6 hours to **Repeat Item 2**. Tap it and choose **Start Date**.
      2. **Format Date**, with that **Adjusted Date** and the custom format `yyyy-MM-dd`.
      3. **If** that **Formatted Date** is `Day text`: **Number**, with **Repeat Item 2**. Tap it and choose **Duration**.
      4. **Otherwise**: **Number**, with 0. Don't leave this out, or part of the date is added as sleep.
   7. After the inner **End Repeat**, **Calculate Statistics**: the **Sum** of **Repeat Results**.
   8. **Calculate**: that sum ÷ 3600. It was in seconds.
   9. **Round Number** to **Hundredths**.
   10. **If** the **Rounded Number** is greater than 0: **Get Contents of URL**, as for steps, but with the `id` of Sleep,
       `Day text` as `day` and the **Rounded Number** as `set`.

If the phone isn't in English, type the words for "Awake" and "In Bed" as the Health app shows them.

## Run them by themselves

In Shortcuts, open **Automation**, add one for **App**, choose an app that you open every day and **Is Opened**, then **Run
Immediately**, and pick the shortcut. Make one for each.

A fixed time looks simpler, but an iPhone hides Health data while it's locked, so a run at night finds nothing.

## When the numbers don't match

- **Too many steps or too much sleep:** several devices or apps may record the same time. In **Find Health Samples**, add a
  filter for **Source** and choose one.
- **Nothing arrives:** put **Show Result** with **Contents of URL** after **Get Contents of URL**, and run it by hand. It
  shows what Pillar answered. [`api.md`](api.md#errors) explains the errors.
- **No sleep at all:** Health may only have "In Bed", which isn't sleep. An Apple Watch or a sleep app adds the rest.
