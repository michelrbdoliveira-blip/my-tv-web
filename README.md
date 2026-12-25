# MY TV web

MY TV leve e direta, sua TV completa e segura.

Versão web para iPhone: abra o link no Safari, toque em Compartilhar e
depois em “Adicionar à Tela de Início” para usar como app.

O login é digitado no aparelho e fica guardado só nele.

Se a fonte entregar o vídeo em HTTP, o iPhone barra dentro da página
HTTPS. Nesse caso, a reserva de vídeo (`proxy-worker.js`, na conta
Cloudflare do dono) entrega o stream em HTTPS: crie o Worker, defina o
segredo `PROXY_SECRET`, copie o endereço `https://…workers.dev` e cole
em Preferências > Reserva de vídeo no app. O endereço fica só no
aparelho.
