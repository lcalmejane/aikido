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
  validation --> published
  validation --> draft : rejected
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
        "done",
        "draft"
      ],
      "limits": {
        "maxAttempts": 3
      },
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
