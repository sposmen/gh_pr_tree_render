/**
 * HTTP Server Settings
 * (sails.config.http)
 *
 * Configuration for the underlying HTTP server in Sails.
 * (for additional recommended settings, see `config/env/production.js`)
 *
 * For more information on configuration, check out:
 * https://sailsjs.com/config/http
 */

const expressStaticGzip = require('express-static-gzip');
const path = require('path');

module.exports.http = {

  /****************************************************************************
  *                                                                           *
  * Sails/Express middleware to run for every HTTP request.                   *
  * (Only applies to HTTP requests -- not virtual WebSocket requests.)        *
  *                                                                           *
  * https://sailsjs.com/documentation/concepts/middleware                     *
  *                                                                           *
  ****************************************************************************/

  middleware: {

    /***************************************************************************
    *                                                                          *
    * The order in which middleware should be run for HTTP requests.           *
    * (This Sails app's routes are handled by the "router" middleware below.)  *
    *                                                                          *
    ***************************************************************************/

    order: [
      'requestLogger',
      'cookieParser',
      'session',
      'accountGuard',
      'bodyParser',
      'compress',
      // 'poweredBy',
      'router',
      'www',
    ],

    accountGuard(req, res, next) {
      const sessionLifetime = require('../lib/session-lifetime');
      sessionLifetime.expire(req.session);
      if (/^\/api\//i.test(req.path)) {
        if (req.session?.login) {
          const { account,digest } = require('../lib/accounts');
          const row=account(req.session.login);
          if (!row || req.session.version !== digest(row.salt)) { delete req.session.login; }
        }
        res.set('Cache-Control','no-store');
        if (!/^\/api\/v1\/(login|register)$/.test(req.path) && !req.session?.login) { return res.sendStatus(401); }
        if (!['GET','HEAD'].includes(req.method) && req.get('X-App-Request') !== '1') { return res.sendStatus(403); }
        // Automatic graph reads still require an unexpired session, but do not count as activity.
        const treePoll = req.method === 'GET' && /^\/api\/v1\/tree\/[^/]+\/[^/]+\/?$/i.test(req.path) && req.get('X-Tree-Poll') === '1';
        if (!treePoll) sessionLifetime.renew(req.session);
      }
      return next();
    },
    requestLogger: function (req, res, next) {
      sails.log.debug(req.method, req.path);
      next();
    },

    www: expressStaticGzip(path.resolve(__dirname, '../.tmp/public'), {
      enableBrotli: true,
      orderPreference: ['br', 'gz'],
      serveStatic: { maxAge: '1y' },
    }),


    /***************************************************************************
    *                                                                          *
    * The body parser that will handle incoming multipart HTTP requests.       *
    *                                                                          *
    * https://sailsjs.com/config/http#?customizing-the-body-parser             *
    *                                                                          *
    ***************************************************************************/


    // bodyParser: (function _configureBodyParser(){
    //   var skipper = require('skipper');
    //   var middlewareFn = skipper({ strict: true });
    //   return middlewareFn;
    // })(),

  },

};
