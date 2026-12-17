<!-- -*- mode: markdown; auto-fill-mode: t; fill-column: 120; -*- -->
---
title: Initial prompts
notes: >
    These are the initial prompts I used for this project.  They sort of serve as an overall statement of intention and
    specification here.
---
I have the free tier of AirTable.  I have a base, a single table at the moment, with a number of fields describing an
elder care log including (but not limited to) the following:

* A EntryTime, including date, time and timezone.
* An optional "Ago" field containing discrete values like "Last Night" or "Yesterday", for backdating the date/time of the entry.
* An optional "DaysAgo" numeric field for backdating in increments of 24 hours.
* An optional exact TimeOfIncident field.
* The three optional time fields provide an effective date/time of the entry, possibly different from raw EntryTime, as
  follows.  Only one has effect, in the following decreasing order of precedence (but only one expected to have a value,
  if any do):
  * TimeOfIncident, in full.
  * DaysAgo, by subtracting n * 24 hours from EntryTime.
  * Ago, by adjusting EntryTime to correspond to 9 pm of the previous day (for "Last Night"), 24 hours previous (for
    "Yesterday"), 9 pm of the night before the previous day, and a "Night Before Last" value indicating 24 hours prior
    to "Last Night".

What is the best way to achieve this?  Should I create a second view (and if so, how do I do that?).  Should I create an
interface?  (Note that I have no AI credits, since I'm on the free tier.)  Should I do something with Google Drive and
automation?  (I don't want to have to spend more money on Google than I already am, unless I have to.  I do already have
Google AI Plus.)

(Each row is a single care log entry, and there can be multiple per day.)

----------------------------------------------------------------

I want the printed/scrollable (without clicking) report to contain the following:

* Grouped by EffectiveDate
* For the group, show:
  * maximum ADL value (in order of selection list, not alphabetic) for all entries in the group
  * The union of all incident types, across all entries in the group
* For each entry in the group, display:
  * Display effective time (w/out date)
  * Notes, formatted wide and tall because they might be long text.  Preserve text styling (e.g., bold, italics).
  * An indication of whether there are attachments.

As the technical person, I will build the report. After that, I'd prefer automation handle the repeated data transfer
and text generation.

What is the best way to do this?  It doesn't have to be in AirTable; maybe I use a Google (Drive?) automation or simply
download data and process it offline with another tool (possibly custom-written).

I want to add an ``AttachmentNote`` to the display view that will be driving data (assuming I use that approach). If no
attachments, should be blank, otherwise should be a text string containing "1 Attachment" or "*n* Attachments" if n>1.
(I understand from earlier chats that the best way to do this is not as an AirTable field, but in the custom report
logic.

I understand from earlier chats that Google Apps is the way forward, given the split between technical builders and
non-technical "users".
