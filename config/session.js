/**
 * Session Configuration
 * (sails.config.session)
 *
 * Use the settings below to configure session integration in your app.
 * (for additional recommended settings, see `config/env/production.js`)
 *
 * For all available options, see:
 * https://sailsjs.com/config/session
 */

module.exports.session = {

  /***************************************************************************
  *                                                                          *
  * Sessions and their signing key survive restarts. Keep SQLite and the     *
  * master key persistent; changing the master key invalidates cookies and   *
  * also prevents decrypting existing GitHub tokens.                         *
  *                                                                          *
  ***************************************************************************/
  secret: require('../lib/session-secret')(),
  adapter: require('../lib/sqlite-session-store'),
  saveUninitialized: false,
  resave: false,
  cookie: { httpOnly: true, sameSite: 'strict', secure: Boolean(process.env.APP_TLS_CERT), maxAge: 8*3600000 },


  /***************************************************************************
  *                                                                          *
  * Customize when built-in session support will be skipped.                 *
  *                                                                          *
  * (Useful for performance tuning; particularly to avoid wasting cycles on  *
  * session management when responding to simple requests for static assets, *
  * like images or stylesheets.)                                             *
  *                                                                          *
  * https://sailsjs.com/config/session                                       *
  *                                                                          *
  ***************************************************************************/
  // isSessionDisabled: function (req){
  //   return !!req.path.match(req._sails.LOOKS_LIKE_ASSET_RX);
  // },

};
