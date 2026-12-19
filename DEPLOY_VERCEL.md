# Deploy na Vercel — PontoAlfa

O projeto já está configurado como aplicação estática Vite (`dist/`) com `vercel.json` pronto para SPA, GPS, câmera (leitura de QR Code) e login com Google.

## Passo a passo

1. **Envie o projeto para o GitHub** (ou importe a pasta direto pela CLI `npx vercel`).
2. **Importe o repositório na Vercel**:
   - Framework Preset: **Vite** (detectado automaticamente)
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - Variáveis de ambiente: **opcional** — o app já usa `firebase-applet-config.json` automaticamente; se preferir, preencha as variáveis `VITE_FIREBASE_*` listadas em `.env.example`.
3. **Autorize o domínio da Vercel no Firebase Authentication (obrigatório para o login Google funcionar)**:
   - Acesse o Firebase Console do projeto (`ancient-booster-418523`).
   - Vá em **Authentication → Settings → Authorized domains → Add domain**.
   - Adicione o domínio gerado pela Vercel (ex.: `seu-app.vercel.app`) e seu domínio próprio, se houver.
4. **HTTPS**: A Vercel já ativa HTTPS automaticamente, requisito necessário para o navegador liberar o **GPS** e a **câmera do QR Code** no celular.
