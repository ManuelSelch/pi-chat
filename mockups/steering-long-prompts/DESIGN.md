# Steering long prompts
- Goal: prevent queued steering from covering the transcript.
- Revision: 2; page: steering-long-prompts; variant: bounded; status: approved.
- Preserve the existing queue heading, bullet list, whitespace, full text and order.
- Scroll the message list independently; keep the heading visible. Cap the list at the smaller of 160px and 25% of viewport height; short queues size naturally.
- No added keyboard-focus or End-key feature, per explicit user request. Long unbroken text wraps.
- States: long (including duplicates), short and empty. Sending appends fake local messages.
- Toolbar state changes reset local interactions. No runtime, consumption, networking or persistence; surrounding transcript is illustrative.
- Approval: user explicitly approved revision 1 in chat, then requested removing the keyboard feature (revision 2). Other approved design unchanged. No changed submission or consumption journeys proposed.
