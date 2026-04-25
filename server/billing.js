const defaultConfig = require('./config');
const defaultStorage = require('./storage');

function createBillingService(deps = {}) {
  const config = deps.config || defaultConfig;
  const storage = deps.storage || defaultStorage;
  const logger = deps.logger || console;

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
      logger.warn && logger.warn('Stripe SDK unavailable:', err.message);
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
    const type = event.type;
    const object = event.data && event.data.object;
    if (!object) return;

    if (type === 'checkout.session.completed') {
      const walletId =
        (object.metadata && object.metadata.walletId) || object.client_reference_id;
      if (!walletId) return;
      await storage.updateSubscription(walletId, {
        status: 'active',
        subscriptionId: object.subscription || null,
        customerId: object.customer || null,
        currentPeriodEnd: null
      });
      return;
    }

    if (
      type === 'customer.subscription.updated' ||
      type === 'customer.subscription.created' ||
      type === 'customer.subscription.deleted'
    ) {
      const customerId = object.customer;
      const walletId = customerId ? await storage.findWalletByCustomerId(customerId) : null;
      if (!walletId) return;
      const endTs = object.current_period_end ? new Date(object.current_period_end * 1000) : null;
      await storage.updateSubscription(walletId, {
        status: object.status,
        subscriptionId: object.id,
        customerId,
        currentPeriodEnd: endTs
      });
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
