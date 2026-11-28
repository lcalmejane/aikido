---
id: livraison
schema: workflow/2
version: 1.0.0
---

# livraison

```json
{
  "states": {
    "build": {
      "actor": "agent",
      "hooks": [
        {
          "ref": "sha256:77aa",
          "name": "test"
        }
      ],
      "next": [
        "ship"
      ]
    },
    "ship": {
      "actor": "card",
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
