This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md



# Contexto de Integração — Hmaz Mobile + Supabase

## Objetivo
Conectar o aplicativo `projetoHmazMobile` (Expo SDK 58 + Expo Router + NativeWind v2) ao mesmo banco de dados Supabase utilizado pela plataforma `HMAZ WEB` (`https://ravpfavtrjelafxubgrg.supabase.co`), eliminando os dados mockados em memória.

## Estrutura e Banco de Dados
- **Cliente Supabase:** Já configurado em `src/lib/supabase.ts` apontando para o projeto de produção compartilhado.
- **Autenticação:** Compartilhada via `src/context/AuthContext.tsx` (`supabase.auth`).
- **Tabelas principais:** `pedidos`, `clientes` e `maquinas`.
  - **Esquema de `maquinas`:** `id` (`int8`, PK), `codigo` (`text` — ex.: `"010"`), `nome` (`text` — ex.: `"Triturador HM1"`), `descricao` (`text`, opcional), `created_at` (`timestamptz`).

## Estado Atual e Escopo da Refatoração
1. **Clientes (`src/app/(expo)/clientes.tsx`):**
   - Remover dados mockados e conectar à tabela `clientes` do Supabase (listagem, busca, cadastro de novo cliente e contagem de pedidos concluídos vinculada à tabela `pedidos`), exibindo códigos reais `#CLI-X`.
2. **Gestão e Modal de Máquinas (`src/app/(expo)/maquinas.tsx`):**
   - Criar a tela de catálogo de máquinas e registrá-la na navegação em `src/app/(expo)/_layout.tsx` e `src/components/ui/app-tabs.tsx`.
   - Listar máquinas da tabela `maquinas` do Supabase, permitir busca e cadastro/edição via `Modal` do React Native usando NativeWind v2.
3. **Kanban de Pedidos (`src/app/(expo)/pedidos.tsx`):**
   - Sincronizar com a tabela `pedidos` do Supabase usando as etapas reais do Web: `A Fazer`, `Em Produção`, `Revisão`, `Concluído`, `Descartado`.
   - No modal de criação/edição de pedido, carregar opções reais das tabelas `clientes` e `maquinas` para seleção e permitir avançar/retroceder etapas atualizando o banco.
4. **Dashboard (`src/app/(expo)/index.tsx`):**
   - Substituir indicadores fictícios por contagens e métricas reais consultadas diretamente das tabelas `pedidos`, `clientes` e `maquinas`.
5. **Ambiente e Higiene do Repositório:**
   - NativeWind v2 (`^2.0.11`) com React 19 / `react-native-web` 0.21 não renderiza estilos na Web. Validar visual e funcionalmente via **Expo Go** (`npx expo start --tunnel`), sem alterar configurações de bundler web.
   - Garantir que não existam pastas `public/` temporárias nem `@expo/ngrok` no `package.json` antes do `git push`.