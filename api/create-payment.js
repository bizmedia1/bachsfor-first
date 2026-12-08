
const crypto = require("crypto");

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({
      success: false,
      message: "Method not allowed"
    });
  }

  const apiKey = process.env.BACHS_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      success: false,
      message: "Bachs API key is not configured"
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
      email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid email address"
      });
    }

    const paymentReference =
      reference ||
      `BACHS_${crypto.randomUUID()}`;

    const amountString = numericAmount.toFixed(2);

    const baseUrl = apiKey.startsWith("sk_sandbox_")
      ? "https://sandbox-api.bachs.io"
      : "https://api.bachs.io";

    const headers = {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Accept": "application/json"
    };

    // STEP 1: Create one-time product

    const productResponse = await fetch(
      `${baseUrl}/v1/products`,
      {
        method: "POST",
        headers: {
          ...headers,
          "Idempotency-Key": `product-${paymentReference}`
        },
        body: JSON.stringify({
          name: "Bachs Payment",
          description: `Payment reference: ${paymentReference}`,
          price: {
            currency: "NGN",
            amount: amountString
          },
          metadata: {
            payment_reference: paymentReference
          }
        })
      }
    );

    const product = await productResponse.json();

    if (!productResponse.ok) {
      console.error("Bachs product error:", product);

      return res.status(productResponse.status).json({
        success: false,
        message: "Could not create payment product",
        error: product.detail || product.message || "Bachs API error"
      });
    }

    // STEP 2: Create checkout session

    const checkoutPayload = {
      product_cart: [
        {
          product_id: product.id
        }
      ],
      payment_method_types: [
        "NGN_BANK_TRANSFER",
        "NGN_CARD"
      ],
      success_url: "https://bachsfor-first.vercel.app",
      reference: paymentReference,
      expires_in_minutes: 60
    };

    if (email) {
      checkoutPayload.customer = {
        email,
        ...(name ? { name } : {})
      };
    }

    const checkoutResponse = await fetch(
      `${baseUrl}/v1/checkout-sessions`,
      {
        method: "POST",
        headers: {
          ...headers,
          "Idempotency-Key": `checkout-${paymentReference}`
        },
        body: JSON.stringify(checkoutPayload)
      }
    );

    const checkout = await checkoutResponse.json();

    if (!checkoutResponse.ok) {
      console.error("Bachs checkout error:", checkout);

      return res.status(checkoutResponse.status).json({
        success: false,
        message: "Could not initialize checkout",
        error: checkout.detail || checkout.message || "Bachs API error"
      });
    }

    return res.status(200).json({
      success: true,
      gateway: "Bachs",
      reference: paymentReference,
      checkout_id: checkout.checkout_id,
      checkout_url: checkout.checkout_url,
      amount: amountString,
      currency: "NGN",
      status: checkout.status
    });

  } catch (error) {
    console.error("Bachs initialization error:", error);

    return res.status(500).json({
      success: false,
      message: "Payment initialization failed"
    });
  }
};
