export const post = (path, body = {}) => fetch(`/api/v1/${path}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'X-App-Request': '1' }, body: JSON.stringify(body),
});
