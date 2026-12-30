export type WhatsAppGatewayConfig = {
  phoneNumberId: string;
  businessAccountId: string;
  accessToken: string;
  templateName: string;
  templateLanguage: string;
};

export type WhatsAppTemplateRequest = {
  url: string;
  headers: Record<string, string>;
  body: string;
};

export const buildWhatsAppTemplateRequest = (
  config: WhatsAppGatewayConfig,
  recipient: string,
  schoolName: string,
  message: string
): WhatsAppTemplateRequest => {
  if (!/^\d+$/.test(config.phoneNumberId)) throw new Error('WhatsApp phone number ID must contain digits only.');
  if (!/^\d+$/.test(config.businessAccountId)) throw new Error('WhatsApp Business Account ID must contain digits only.');
  if (!config.accessToken.trim()) throw new Error('WhatsApp access token is required.');
  if (!/^[a-z0-9_]{1,512}$/.test(config.templateName)) throw new Error('WhatsApp template name is invalid.');
  if (!/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(config.templateLanguage)) throw new Error('WhatsApp template language code is invalid.');
  if (!/^255\d{9}$/.test(recipient)) throw new Error('WhatsApp recipients must be normalized Tanzania mobile numbers.');

  return {
    url: `https://graph.facebook.com/v23.0/${config.phoneNumberId}/messages`,
    headers: {
      Authorization: `Bearer ${config.accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: recipient,
      type: 'template',
      template: {
        name: config.templateName,
        language: { code: config.templateLanguage },
        components: [{
          type: 'body',
          parameters: [
            { type: 'text', text: schoolName },
            { type: 'text', text: message }
          ]
        }]
      }
    })
  };
};
