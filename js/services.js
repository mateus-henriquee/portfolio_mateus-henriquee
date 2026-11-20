// ==========================================
// SERVIÇOS: todo botão com data-wa abre o WhatsApp com mensagem pronta
// Troque o número abaixo se mudar de celular (formato: 55 + DDD + número, só dígitos)
// ==========================================
(() => {
    const WHATSAPP = typeof WHATSAPP_NUMBER !== 'undefined' ? WHATSAPP_NUMBER : '5511953401384';

    const waLink = (assunto) => {
        const msg = `Olá, Mateus! Vi seu portfólio e quero conversar sobre ${assunto}. Pode me mandar uma prévia gratuita?`;
        return `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`;
    };

    // link funciona mesmo sem JS (cai no #contato); com JS vira WhatsApp
    document.querySelectorAll('[data-wa]').forEach(a => { a.href = waLink(a.dataset.wa); });

    window.whatsappLink = waLink;
})();
