# Plan 2 Manual Smoke Checklist

Run after `pnpm build`, loading `dist/` unpacked, with both API keys set in Options.

## Per platform — repeat for Meet, Zoom web, Teams web

- [ ] Joining a call switches overlay from idle to Live (green dot)
- [ ] Speaking aloud shows `[me] …` in the transcript strip
- [ ] Other party speaking shows `[other] …`
- [ ] A direct question (e.g., "Can you walk me through X?") fires an answer card within ~2 s
- [ ] Cmd/Ctrl+Shift+A always fires an answer (bypasses classifier)
- [ ] Answer quality: one-sentence lead, 2-5 bullets, SA tone, ≤300 words
- [ ] Question not in folder (e.g., "latest Kubernetes minor version?") triggers web_search; "searching…" label appears briefly
- [ ] Question that IS in folder is answered without web_search
- [ ] Copy copies the answer to clipboard
- [ ] Dismiss clears the card
- [ ] Leaving the call stops audio capture (mic indicator off) and hides overlay

## Failure modes

- [ ] Denying mic → red dot + "Grant mic access"
- [ ] Deepgram reconnect after network blip (<16 s)
- [ ] New question mid-answer cancels the previous stream

## Settings

- [ ] "Enable web search fallback" disabled → uncovered questions get "I don't have a grounded answer"
