/**
 * Skips the guide that is offered after the first settings whenever it comes up, because most tests are about what is under it.
 * @param {object} page - A page before it opens the app.
 */
const skipWelcome = page => page.addLocatorHandler(page.locator('#help .shut [data-g="close"]'), async skip => {
  await skip.click();
  await page.waitForFunction(() => !document.querySelector('#main').inert); // it rests for a moment, so that a double tap does no harm
});

module.exports = { skipWelcome };
