# 📦 Cubagem em AR

Simulador interativo de empilhamento de cargas em **Realidade Aumentada na Web** (desenvolvido com **Three.js** e **WebXR**). O objetivo é posicionar caixas de dimensões aleatórias sobre um palete virtual respeitando regras físicas de equilíbrio e hierarquia de cores.

---

## 📱 Pré-requisitos

Antes de começar, verifique se o seu dispositivo atende às exigências do WebXR:

- **Sistema:** Celular **Android** com navegador **Google Chrome** atualizado.
- **Serviço de RA:** Aplicativo *Google Play Services para RA* (ARCore) instalado.
- **Limitação iOS:** iPhones não são suportados (o Safari/iOS não oferece suporte a WebXR AR).
- **Conexão segura:** O WebXR exige `HTTPS` ou `localhost`. Para facilitar o acesso pelo celular, o projeto já inclui um túnel da **Cloudflare** que gera uma URL `https://` válida automaticamente.

---

## 🚀 Como executar o projeto

Você pode rodar o aplicativo localmente no seu computador ou hospedá-lo em um servidor Linux usando Docker.

### Opção 1: Rodar localmente (PC + Celular)

Requer **Node.js** instalado. No diretório do projeto, instale as dependências e inicie o servidor:

```bash
npm install
npm start
```

Em um **segundo terminal** (na mesma pasta), abra o túnel HTTPS:

```bash
npm run tunel
```

> **Nota:** Na primeira execução, o comando faz o download do binário do túnel (requer acesso à internet).

O terminal exibirá um endereço no formato `https://<nome-aleatorio>.trycloudflare.com`. Acesse esse link pelo Chrome no celular e toque no botão para iniciar a sessão de AR.

---

### Opção 2: Rodar em servidor Linux com Docker

Usando Docker, não é necessário instalar o Node.js no servidor nem liberar portas no firewall ou painel do provedor de nuvem.

#### 1. Instale o Git e o Docker (Ubuntu/Debian)
```bash
sudo apt-get update
sudo apt-get install -y git
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
```
*Encerre a sessão do terminal e conecte-se novamente para aplicar a permissão do grupo `docker`.*

#### 2. Clone o repositório
```bash
git clone https://github.com/SEU-USUARIO/cubagem-webxr.git
```

#### 3. Construa e inicie os contêineres
Execute o comando **dentro da pasta `docker`**:
```bash
cd cubagem-webxr/docker
docker compose up -d --build
```

#### 4. Obtenha o link de acesso
Aguarde cerca de 10 segundos após subir os serviços e execute:
```bash
docker compose logs tunel 2>&1 | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | tail -1
```
*Sempre que o túnel reiniciar, um novo endereço será gerado. Repita o comando acima para consultá-lo.*

#### Comandos úteis de gerenciamento
*(Execute sempre a partir de `cubagem-webxr/docker`)*

| Ação | Comando |
| :--- | :--- |
| **Atualizar aplicação** | `git pull && docker compose up -d --build` |
| **Parar serviços** | `docker compose down` |
| **Acompanhar logs** | `docker compose logs -f` |
| **Verificar status** | `docker compose ps` |

> **Configuração de porta:** A porta interna do app é definida pela variável `PORTA` em `docker/.env` (padrão `8080`, acessível apenas localmente no servidor).

> **Dica para Oracle Cloud (Free Tier):** VMs gratuitas ociosas podem ser desligadas automaticamente. Para reativá-la, acesse o console em **Compute → Instances**, selecione a máquina e clique em **Start** (ou **Reboot**). Os contêineres subirão sozinhos, mas será necessário consultar a nova URL do túnel (passo 4).

---

## 🎮 Guia de uso

1. **Posicionar o palete:** Ao entrar no modo AR, aponte a câmera para o chão ou uma mesa. Assim que a superfície for mapeada, o palete aparecerá — toque na tela para fixá-lo.
2. **Escolher e girar caixas:** Uma prévia translúcida acompanha a sua mira. Use os botões **Vermelha**, **Verde** ou **Azul** para sortear uma nova caixa daquela cor, e **Girar** para rotacioná-la.
3. **Empilhar:** Toque na tela para soltar a caixa. Se o posicionamento for válido, ela será fixada e uma nova caixa aleatória surgirá imediatamente.
4. **Mover:** Ative o modo **Mover**, aponte para uma caixa livre e toque nela. Escolha o novo local, gire se necessário e toque para confirmar. O botão **Cancelar** retorna a caixa à posição original.
5. **Excluir:** Ative o modo **Excluir**, mire em uma caixa livre e toque para removê-la. O modo permanece ligado até você tocar em **Cancelar**.
6. **Reiniciar ou Sair:** **Reiniciar** limpa todo o cenário (mediante confirmação) e reinicia a detecção de superfície. **Sair do AR** encerra a experiência.

---

## 📐 Regras da simulação

- **Dimensões das caixas:** Valores inteiros sorteados entre **6 cm e 14 cm**.
- **Dimensões do palete:** **40 × 30 × 4 cm**.

### Classificação por volume ($V$)

| Cor | Faixa de volume |
| :--- | :--- |
| 🔴 **Vermelha** | $V > 1.100\text{ cm}^3$ |
| 🟢 **Verde** | $750\text{ cm}^3 \le V \le 1.100\text{ cm}^3$ *(inclui exatamente 750 e 1.100)* |
| 🔵 **Azul** | $V < 750\text{ cm}^3$ |

### Hierarquia de empilhamento

| Caixa superior | Pode ser apoiada sobre |
| :--- | :--- |
| 🔴 **Vermelha** | Palete, Vermelha |
| 🟢 **Verde** | Palete, Verde, Vermelha |
| 🔵 **Azul** | Palete, Azul, Verde, Vermelha |

### Validação física e restrições

A caixa sempre desce até encostar na superfície mais alta abaixo dela. O posicionamento será **bloqueado** se:
- Qualquer parte da caixa ultrapassar os limites do palete;
- Houver sobreposição/colisão com outra caixa;
- O centro da base não estiver apoiado em nenhuma superfície (risco de tombamento);
- Qualquer uma das caixas de apoio violar a tabela de cores (se houver múltiplos apoios, todos precisam ser válidos).

> **Regras de edição:** Só é possível **mover** ou **excluir** caixas que estejam totalmente livres na parte superior (sem nenhuma outra caixa apoiada, mesmo que parcialmente). Essas ações nunca deslocam as demais caixas.

### Feedback visual (cores das bordas 3D)

| Cor da borda | O que indica |
| :--- | :--- |
| 🟨 **Amarela** | Posição válida, ou caixa na mira liberada para mover/excluir |
| 🟪 **Magenta** | Posição inválida, ou caixa na mira bloqueada para edição |
| 🟦 **Ciano** | Destaca as caixas que causam o conflito (sobrepostas ou apoio de cor proibida) |

---
