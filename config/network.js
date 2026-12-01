const fs = require('node:fs');
module.exports.explicitHost = '127.0.0.1';
if (process.env.APP_TLS_CERT) {
  module.exports.explicitHost = process.env.APP_LAN_HOST || '0.0.0.0';
  module.exports.ssl = { cert: fs.readFileSync(process.env.APP_TLS_CERT,'utf8'), key: fs.readFileSync(process.env.APP_TLS_KEY,'utf8') };
}
