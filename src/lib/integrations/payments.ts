export interface PaymentGatewayStatus {
  onlineGatewayConfigured: boolean;
  supportedMethods: string[];
  missingConfig: string[];
}

export function getPaymentGatewayStatus(): PaymentGatewayStatus {
  const key = process.env.PAYMENT_GATEWAY_KEY?.trim();
  const secret = process.env.PAYMENT_GATEWAY_SECRET?.trim();

  if (key && secret) {
    return {
      onlineGatewayConfigured: true,
      supportedMethods: ["CASH", "UPI", "BANK_TRANSFER", "CARD", "ONLINE_GATEWAY"],
      missingConfig: [],
    };
  }

  return {
    onlineGatewayConfigured: false,
    supportedMethods: ["CASH", "UPI", "BANK_TRANSFER", "CARD"],
    missingConfig: ["PAYMENT_GATEWAY_KEY", "PAYMENT_GATEWAY_SECRET"],
  };
}
