---
id: demo
schema: workflow/2
version: 1.0.0
---

# demo

```json
{
  "states": {
    "prepare": {
      "actor": "agent",
      "next": [
        "approve"
      ]
    },
    "approve": {
      "actor": "human",
      "next": [
        "done",
        "refused"
      ]
    },
    "done": {
      "final": true
    },
    "refused": {
      "final": true
    }
  }
}
```
