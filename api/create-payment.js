
const { Bachs } = require("@bachs/sdk");

const bachs = new Bachs({
  apiKey: process.env.BACHS_API_KEY
});

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({
      success: false,
      message: "Method not allowed"
    });
  }

  try {
    const {
      amount,
      email,
      name,
      reference
    } = req.body || {};

    const numericAmount = Number(amount);

    if (
      !Number.isFinite(numericAmount) ||
      numericAmount <= 0 ||
      numericAmount > 1000000
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment amount"
      });
    }

    if (
      !reference ||
      typeof reference !== "string" ||
      reference.length > 128 ||
      !/^[a-zA-Z0-9_-]+$/.test(reference)
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid unique payment reference is required"
      });
    }

    if (
      !email ||
      typeof email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid email address is required"
      });
    }

    const amountString = numericAmount.toFixed(2);

    const checkout = await bachs.checkoutSessions.create(
      {
        pricing: {
          currency: "NGN",
          amount: amountString
        },

        customer: {
          email,
          ...(name ? { name } : {})
        },

        reference,

        success_url:
          "https://bachsfor-first.vercel.app/"
      },
      {
        idempotencyKey: `checkout-${reference}`
      }
    );

    return res.status(200).json({
      success: true,
      gateway: "Bachs",
      reference,
      checkout_id: checkout.checkout_id,
      checkout_url: checkout.checkout_url,
      amount: amountString,
      currency: "NGN"
    });

  } catch (error) {
    console.error("Bachs checkout error:", {
      statusCode: error.statusCode,
      errorCode: error.errorCode
    });

    return res.status(
      error.statusCode || 500
    ).json({
      success: false,
      message: "Payment initialization failed",
      error: error.errorCode || "INTERNAL_ERROR"
    });
  }
};
