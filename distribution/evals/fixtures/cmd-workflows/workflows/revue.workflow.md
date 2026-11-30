---
id: revue
schema: workflow/2
version: 1.0.0
---

# revue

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
        "done"
      ]
    },
    "done": {
      "final": true
    }
  }
}
```
