// Run locally as the administrator; share only the invitation with the recipient.
const {randomBytes,createHash}=require('node:crypto');
const invite=randomBytes(32).toString('base64url');
console.log(`Invitación: ${invite}\nexport APP_INVITE_HASH=${createHash('sha256').update(invite).digest('hex')}`);
