---
id: demo-incomplet
schema: workflow/2
version: 1.0.0
---

# demo-incomplet

```json
{
  "states": {
    "start": {
      "actor": "agent",
      "next": [
        "stuck"
      ]
    },
    "stuck": {
      "actor": "human",
      "next": []
    }
  }
}
```
