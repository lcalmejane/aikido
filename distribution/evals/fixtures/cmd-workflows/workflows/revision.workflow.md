---
id: revision
schema: workflow/2
version: 1.0.0
---

# revision

```json
{
  "states": {
    "revise": {
      "actor": "agent",
      "next": [
        "revise",
        "done"
      ],
      "limits": {
        "maxAttempts": 3
      }
    },
    "done": {
      "final": true
    }
  }
}
```
