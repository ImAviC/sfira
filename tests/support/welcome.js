/**
 * Skips the guide that is offered after the first settings whenever it comes up, because most tests are about what is under it.
 * @param {object} page - A page before it opens the app.
 */
const skipWelcome = page => page.addLocatorHandler(page.locator('#help .shut [data-g="close"]'), skip => skip.click());

module.exports = { skipWelcome };
