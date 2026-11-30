---
locale: en
---
# __NAME__

Generate __NAME__ results through the vendor API: submit a task, poll its status, then download the result.

## Channel setup

- Channel type: Task Plugin. Select this plugin, then enter the vendor API key.
- API address: leave empty to use the plugin's default, or enter the vendor address the administrator should call.
- To use another New API server as the upstream, choose the New API channel type and enable the same plugin there.

## Models and endpoints

| Endpoint | Purpose | Models |
| --- | --- | --- |
| `POST /v1/tasks/__KEY__` | Submit a generation task | `__MODEL__` |
| `GET /v1/tasks/{task_id}` | Read the task status | same |
| `GET /v1/tasks/{task_id}/artifacts` | List the produced files | same |

## Billing

- The plugin reports usage facts; set the price per model in the instance's model price settings.
- The facts the plugin reports for this model are listed in the plugin detail page.

## Example

```bash
curl https://your-gateway.example.com/v1/tasks/__KEY__ \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{"model": "__MODEL__", "prompt": "A paper boat on a rainy street"}'
```

Poll the returned `task_id`, then read the artifact list for the result address.
