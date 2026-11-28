---
id: review-flow
schema: workflow/2
version: 1
---

# Review flow

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> validation
  validation --> done
  validation --> draft
```

```json
{
  "states": {
    "draft": {
      "next": [
        "validation"
      ]
    },
    "validation": {
      "next": [
        "draft"
      ],
      "hooks": [
        {
          "ref": "sha256:3f1c…",
          "name": "lint"
        }
      ]
    },
    "done": {
      "final": true
    }
  }
}
```
