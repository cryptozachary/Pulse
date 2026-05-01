const defaultConfig = require('./config');
const defaultStorage = require('./storage');

function createBillingService(deps = {}) {
  const config = deps.config || defaultConfig;
  const storage = deps.storage || defaultStorage;
  const { createLogger } = require('./logger');
  const logger = deps.logger || createLogger();

  const stripeConfig = config.stripe || {};
  let stripe = deps.stripe || null;
  function getStripe() {
    if (stripe) return stripe;
    if (!stripeConfig.secretKey) return null;
    try {
      const Stripe = require('stripe');
      const Ctor = Stripe.default || Stripe;
      stripe = new Ctor(stripeConfig.secretKey, { apiVersion: '2024-06-20' });
      return stripe;
    } catch (err) {
      logger.warn('Stripe SDK unavailable', { error: err.message });
      return null;
    }
  }

  function isEnabled() {
    return Boolean(stripeConfig.secretKey && stripeConfig.priceId && getStripe());
  }

  async function createCheckoutSession({ walletId, returnUrl }) {
    const client = getStripe();
    if (!client) throw new Error('billing not configured');
    const wallet = await storage.getWallet(walletId);
    const successUrl = stripeConfig.successUrl || `${config.baseUrl}/?upgrade=success`;
    const cancelUrl = stripeConfig.cancelUrl || returnUrl || `${config.baseUrl}/?upgrade=cancel`;

    const params = {
      mode: 'subscription',
      line_items: [{ price: stripeConfig.priceId, quantity: 1 }],
      success_url: successUrl,
      cancel_url: cancelUrl,
      client_reference_id: walletId,
      metadata: { walletId }
    };
    if (stripeConfig.automaticTaxEnabled) {
      params.automatic_tax = { enabled: true };
      // Required by Stripe Tax to know what address to tax against.
      params.customer_update = { address: 'auto' };
    }
    if (wallet.stripeCustomerId) params.customer = wallet.stripeCustomerId;
    else if (wallet.email) params.customer_email = wallet.email;

    const session = await client.checkout.sessions.create(params);
    return { id: session.id, url: session.url };
  }

  async function createPortalSession({ walletId, returnUrl }) {
    const client = getStripe();
    if (!client) throw new Error('billing not configured');
    const wallet = await storage.getWallet(walletId);
    if (!wallet.stripeCustomerId) throw new Error('no billing history for wallet');
    const session = await client.billingPortal.sessions.create({
      customer: wallet.stripeCustomerId,
      return_url: returnUrl || config.baseUrl
    });
    return { url: session.url };
  }

  function verifyWebhook(rawBody, signature) {
    const client = getStripe();
    if (!client) throw new Error('billing not configured');
    if (!stripeConfig.webhookSecret) throw new Error('webhook secret not configured');
    return client.webhooks.constructEvent(rawBody, signature, stripeConfig.webhookSecret);
  }

  async function handleEvent(event) {
    if (!event || !event.id) return;
    if (await storage.wasEventProcessed(event.id)) {
      return { skipped: true, reason: 'already_processed' };
    }
    const type = event.type;
    const object = event.data && event.data.object;
    if (!object) {
      await storage.markEventProcessed(event.id);
      return;
    }

    try {
      if (type === 'checkout.session.completed') {
        const walletId =
          (object.metadata && object.metadata.walletId) || object.client_reference_id;
        if (walletId) {
          await storage.updateSubscription(walletId, {
            status: 'active',
            subscriptionId: object.subscription || null,
            customerId: object.customer || null,
            currentPeriodEnd: null
          });
        }
      } else if (
        type === 'customer.subscription.updated' ||
        type === 'customer.subscription.created' ||
        type === 'customer.subscription.deleted'
      ) {
        const customerId = object.customer;
        const walletId = customerId ? await storage.findWalletByCustomerId(customerId) : null;
        if (walletId) {
          const endTs = object.current_period_end
            ? new Date(object.current_period_end * 1000)
            : null;
          await storage.updateSubscription(walletId, {
            status: object.status,
            subscriptionId: object.id,
            customerId,
            currentPeriodEnd: endTs
          });
        }
      }
    } finally {
      await storage.markEventProcessed(event.id);
    }
  }

  return {
    isEnabled,
    createCheckoutSession,
    createPortalSession,
    verifyWebhook,
    handleEvent
  };
}

module.exports = { createBillingService };
