import {
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Edit2,
  Moon,
  Package,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
  User,
  Wrench,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../../lib/supabase";

// --- SINCRONIZADOR GLOBAL DE TEMA (CLARO / ESCURO) ---
const globalTheme = globalThis as unknown as {
  __hmazIsDark?: boolean;
  __hmazListeners?: Set<(val: boolean) => void>;
};
if (!globalTheme.__hmazListeners) {
  globalTheme.__hmazListeners = new Set();
}

function useGlobalTheme() {
  const [isDark, setIsDark] = useState<boolean>(!!globalTheme.__hmazIsDark);

  useEffect(() => {
    const listener = (novoValor: boolean) => setIsDark(novoValor);
    globalTheme.__hmazListeners!.add(listener);
    setIsDark(!!globalTheme.__hmazIsDark);
    return () => {
      globalTheme.__hmazListeners!.delete(listener);
    };
  }, []);

  const toggleTheme = () => {
    const novoValor = !globalTheme.__hmazIsDark;
    globalTheme.__hmazIsDark = novoValor;
    globalTheme.__hmazListeners!.forEach((fn) => fn(novoValor));
  };

  return { isDark, toggleTheme };
}

function formatarMoedaInput(valor: string): string {
  const apenasDigitos = valor.replace(/\D/g, "");
  if (!apenasDigitos) return "";
  const numero = parseInt(apenasDigitos, 10) / 100;
  return numero.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function converterMoedaParaNumero(valorFormatado: string): number {
  const apenasDigitos = valorFormatado.replace(/\D/g, "");
  if (!apenasDigitos) return 0;
  return parseInt(apenasDigitos, 10) / 100;
}

type EtapaPedido =
  | "A Fazer"
  | "Em Produção"
  | "Revisão"
  | "Concluído"
  | "Descartado";

interface Pedido {
  id: number;
  codigo: string;
  maquina: string;
  cliente: string;
  quantidade: number;
  valorTotal: number;
  dataCriacao: string;
  etapa: EtapaPedido;
  observacao?: string;
}

interface ProdutoCatalogo {
  id: number;
  codigo?: string;
  nome: string;
}

const COLUNAS: {
  id: EtapaPedido;
  titulo: string;
  corTopo: string;
  corBadge: string;
  corTexto: string;
}[] = [
  {
    id: "A Fazer",
    titulo: "A Fazer",
    corTopo: "border-t-zinc-500",
    corBadge: "bg-zinc-500/20",
    corTexto: "text-zinc-400",
  },
  {
    id: "Em Produção",
    titulo: "Em Produção",
    corTopo: "border-t-blue-500",
    corBadge: "bg-blue-500/20",
    corTexto: "text-blue-500",
  },
  {
    id: "Revisão",
    titulo: "Revisão",
    corTopo: "border-t-amber-500",
    corBadge: "bg-amber-500/20",
    corTexto: "text-amber-500",
  },
  {
    id: "Concluído",
    titulo: "Concluído",
    corTopo: "border-t-emerald-500",
    corBadge: "bg-emerald-500/20",
    corTexto: "text-emerald-500",
  },
  {
    id: "Descartado",
    titulo: "Descartado",
    corTopo: "border-t-rose-500",
    corBadge: "bg-rose-500/20",
    corTexto: "text-rose-500",
  },
];

function normalizarStatusBancoParaInterface(statusBanco: string): EtapaPedido {
  if (!statusBanco) return "A Fazer";
  switch (statusBanco.toLowerCase()) {
    case "pendente":
    case "a fazer":
    case "a_fazer":
      return "A Fazer";
    case "em producao":
    case "em produção":
    case "produção":
    case "producao":
      return "Em Produção";
    case "revisao":
    case "revisão":
      return "Revisão";
    case "concluido":
    case "concluído":
      return "Concluído";
    case "cancelado":
    case "descartado":
    case "descartados":
      return "Descartado";
    default:
      return "A Fazer";
  }
}

function normalizarStatusInterfaceParaBanco(etapa: EtapaPedido): string {
  switch (etapa) {
    case "A Fazer":
      return "Pendente";
    case "Em Produção":
      return "Em Producao";
    case "Revisão":
      return "Revisao";
    case "Concluído":
      return "Concluido";
    case "Descartado":
      return "Cancelado";
  }
}

const { width } = Dimensions.get("window");
const LARGURA_COLUNA = Math.min(width * 0.85, 340);

export default function PedidosScreen() {
  const { isDark, toggleTheme } = useGlobalTheme();
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [listaClientes, setListaClientes] = useState<
    { id: number; nome: string }[]
  >([]);
  const [listaProdutos, setListaProdutos] = useState<ProdutoCatalogo[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [salvando, setSalvando] = useState<boolean>(false);
  const [cardExpandidoId, setCardExpandidoId] = useState<number | null>(null);

  // Estados do Modal (Novo / Editar Pedido)
  const [modalVisible, setModalVisible] = useState(false);
  const [pedidoEditando, setPedidoEditando] = useState<Pedido | null>(null);
  const [novaMaquina, setNovaMaquina] = useState("");
  const [novoCliente, setNovoCliente] = useState("");
  const [novaQuantidade, setNovaQuantidade] = useState("1");
  const [novoValor, setNovoValor] = useState("");
  const [novaObs, setNovaObs] = useState("");

  const carregarDados = useCallback(async () => {
    try {
      // 1. Pedidos
      const { data, error } = await supabase
        .from("pedidos")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      const formatados: Pedido[] = (data || []).map((p: any) => ({
        id: p.id,
        codigo: `PED-${p.id}`,
        maquina: p.produto || p.maquina || "Produto não definido",
        cliente: p.cliente || "Cliente não definido",
        quantidade: Number(p.quantidade) || 1,
        valorTotal: Number(p.valor_total || p.valorTotal) || 0,
        dataCriacao: p.created_at
          ? new Date(p.created_at).toLocaleDateString("pt-BR")
          : "Sem data",
        etapa: normalizarStatusBancoParaInterface(p.status),
        observacao: p.observacao || "",
      }));

      setPedidos(formatados);
      if (formatados.length > 0) {
        setCardExpandidoId((prev) => prev ?? formatados[0].id);
      }

      // 2. Clientes
      let { data: clientesData, error: errClientes } = await supabase
        .from("clientes")
        .select("*")
        .order("nome", { ascending: true });

      if (errClientes) {
        const fallbackClientes = await supabase
          .from("clientes")
          .select("*")
          .order("id", { ascending: true });
        if (!fallbackClientes.error) {
          clientesData = fallbackClientes.data;
        }
      }

      setListaClientes(
        (clientesData || []).map((c: any) => ({
          id: c.id,
          nome:
            c.nome ||
            c.razao_social ||
            c.nome_fantasia ||
            c.cliente ||
            "Sem nome",
        })),
      );

      // 3. Produtos / Máquinas cadastradas na Web
      const { data: produtosData, error: errProdutos } = await supabase
        .from("produtos")
        .select("id, codigo, nome")
        .order("nome", { ascending: true });

      if (!errProdutos) {
        setListaProdutos(
          (produtosData || []).map((m: any) => ({
            id: m.id,
            codigo: m.codigo || "",
            nome: m.nome || "Sem nome",
          })),
        );
      }
    } catch (err: any) {
      console.error("Erro ao carregar dados do Kanban:", err.message);
      Alert.alert(
        "Erro de conexão",
        "Não foi possível carregar os pedidos do Supabase.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  const onRefresh = () => {
    setRefreshing(true);
    carregarDados();
  };

  const toggleExpandir = (id: number) => {
    setCardExpandidoId((prev) => (prev === id ? null : id));
  };

  const abrirModalPedido = (pedido: Pedido | null = null) => {
    if (pedido) {
      setPedidoEditando(pedido);
      setNovaMaquina(pedido.maquina || "");
      setNovoCliente(pedido.cliente || "");
      setNovaQuantidade(String(pedido.quantidade || 1));
      setNovoValor(
        pedido.valorTotal
          ? pedido.valorTotal.toLocaleString("pt-BR", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })
          : "",
      );
      setNovaObs(pedido.observacao || "");
    } else {
      setPedidoEditando(null);
      setNovaMaquina("");
      setNovoCliente("");
      setNovaQuantidade("1");
      setNovoValor("");
      setNovaObs("");
    }
    setModalVisible(true);
  };

  const mudarEtapa = async (
    id: number,
    etapaAtual: EtapaPedido,
    direcao: "avancar" | "retroceder",
  ) => {
    const fluxo: EtapaPedido[] = [
      "A Fazer",
      "Em Produção",
      "Revisão",
      "Concluído",
    ];
    const indiceAtual = fluxo.indexOf(etapaAtual);

    if (indiceAtual === -1) return;

    const novoIndice =
      direcao === "avancar" ? indiceAtual + 1 : indiceAtual - 1;

    if (novoIndice >= 0 && novoIndice < fluxo.length) {
      const novaEtapa = fluxo[novoIndice];
      const valorBanco = normalizarStatusInterfaceParaBanco(novaEtapa);

      setPedidos((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, etapa: novaEtapa } : item,
        ),
      );

      const { error } = await supabase
        .from("pedidos")
        .update({ status: valorBanco })
        .eq("id", id);

      if (error) {
        console.error("Erro ao atualizar etapa:", error.message);
        Alert.alert("Erro", "Não foi possível atualizar a etapa no banco.");
        carregarDados();
      }
    }
  };

  const alterarDescarte = async (id: number, etapaAtual: EtapaPedido) => {
    const novaEtapa: EtapaPedido =
      etapaAtual === "Descartado" ? "A Fazer" : "Descartado";
    const valorBanco = normalizarStatusInterfaceParaBanco(novaEtapa);

    setPedidos((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, etapa: novaEtapa } : item,
      ),
    );

    const { error } = await supabase
      .from("pedidos")
      .update({ status: valorBanco })
      .eq("id", id);

    if (error) {
      console.error("Erro ao alterar descarte:", error.message);
      Alert.alert("Erro", "Não foi possível atualizar o status no banco.");
      carregarDados();
    }
  };

  const handleSalvarPedido = async () => {
    if (!novaMaquina.trim() || !novoCliente.trim()) {
      Alert.alert(
        "Campos obrigatórios",
        "Selecione a máquina e o cliente do pedido.",
      );
      return;
    }

    setSalvando(true);
    try {
      const valorNumerico = converterMoedaParaNumero(novoValor);
      const qtdNumerica = parseInt(novaQuantidade, 10) || 1;

      if (pedidoEditando) {
        const { error } = await supabase
          .from("pedidos")
          .update({
            cliente: novoCliente.trim(),
            produto: novaMaquina.trim(),
            quantidade: qtdNumerica,
            valor_total: valorNumerico,
            valor_parcela: valorNumerico,
            observacao: novaObs.trim() || null,
          })
          .eq("id", pedidoEditando.id);

        if (error) throw error;
        await carregarDados();
      } else {
        const { data, error } = await supabase
          .from("pedidos")
          .insert([
            {
              cliente: novoCliente.trim(),
              produto: novaMaquina.trim(),
              quantidade: qtdNumerica,
              valor_total: valorNumerico,
              status: "Pendente",
              observacao: novaObs.trim() || null,
              condicao_pagamento: "a_vista",
              num_parcelas: 1,
              valor_parcela: valorNumerico,
            },
          ])
          .select()
          .single();

        if (error) throw error;

        if (data) {
          await carregarDados();
          setCardExpandidoId(data.id);
        }
      }

      setPedidoEditando(null);
      setNovaMaquina("");
      setNovoCliente("");
      setNovaQuantidade("1");
      setNovoValor("");
      setNovaObs("");
      setModalVisible(false);
    } catch (err: any) {
      console.error("Erro ao salvar pedido:", err.message);
      Alert.alert(
        "Erro ao salvar",
        err.message || "Não foi possível salvar o pedido no banco.",
      );
    } finally {
      setSalvando(false);
    }
  };

  // Classes dinâmicas do Tema Global
  const bgTela = isDark ? "bg-slate-950" : "bg-slate-100";
  const bgColuna = isDark
    ? "bg-slate-900 border-slate-800"
    : "bg-slate-200/80 border-slate-200";
  const bgCard = isDark
    ? "bg-slate-800/90 border-slate-700"
    : "bg-white border-slate-100";
  const textoTitulo = isDark ? "text-white" : "text-slate-800";
  const textoSub = isDark ? "text-slate-400" : "text-slate-500";
  const bgModal = isDark ? "bg-slate-900" : "bg-white";
  const bgInput = isDark
    ? "bg-slate-800 border-slate-700 text-white"
    : "bg-slate-50 border-slate-200 text-slate-800";

  return (
    <View className={`flex-1 ${bgTela}`}>
      {/* Cabeçalho da Tela */}
      <View className="bg-slate-900 pt-12 pb-5 px-6 rounded-b-3xl shadow-md">
        <View className="flex-row justify-between items-center">
          <View>
            <Text className="text-slate-400 text-xs font-semibold uppercase tracking-wider">
              Chão de Fábrica • Hmaz
            </Text>
            <Text className="text-white text-2xl font-bold mt-0.5">
              Quadro Kanban
            </Text>
          </View>

          <View className="flex-row items-center gap-2.5">
            <View className="bg-blue-600/20 border border-blue-500/30 px-3 py-1.5 rounded-full">
              <Text className="text-blue-400 text-xs font-bold">
                {pedidos.length} Pedidos
              </Text>
            </View>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={toggleTheme}
              className={`p-2 rounded-xl border ${
                isDark
                  ? "bg-amber-500/20 border-amber-500/40"
                  : "bg-slate-800 border-slate-700"
              }`}
            >
              {isDark ? (
                <Sun size={18} color="#fbbf24" />
              ) : (
                <Moon size={18} color="#94a3b8" />
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#2563eb" />
          <Text className={`mt-3 text-sm font-medium ${textoSub}`}>
            Sincronizando com o banco Hmaz...
          </Text>
        </View>
      ) : (
        /* Rolagem Horizontal das Colunas do Kanban */
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={LARGURA_COLUNA + 16}
          decelerationRate="fast"
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 16,
            paddingBottom: 100,
          }}
        >
          {COLUNAS.map((coluna) => {
            const pedidosDaColuna = pedidos.filter(
              (p) => p.etapa === coluna.id,
            );

            return (
              <View
                key={coluna.id}
                style={{ width: LARGURA_COLUNA }}
                className={`rounded-2xl mr-4 p-3.5 border border-t-4 ${bgColuna} ${coluna.corTopo}`}
              >
                {/* Cabeçalho da Coluna */}
                <View className="flex-row justify-between items-center mb-3 px-1">
                  <Text className={`text-base font-bold ${textoTitulo}`}>
                    {coluna.titulo}
                  </Text>
                  <View
                    className={`px-2.5 py-0.5 rounded-full ${coluna.corBadge}`}
                  >
                    <Text className={`text-xs font-bold ${coluna.corTexto}`}>
                      {pedidosDaColuna.length}
                    </Text>
                  </View>
                </View>

                {/* Lista de Cartões da Coluna */}
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  refreshControl={
                    <RefreshControl
                      refreshing={refreshing}
                      onRefresh={onRefresh}
                      tintColor="#2563eb"
                    />
                  }
                >
                  {pedidosDaColuna.length === 0 ? (
                    <View
                      className={`rounded-xl p-6 items-center justify-center border border-dashed mt-2 ${
                        isDark
                          ? "bg-slate-800/40 border-slate-700"
                          : "bg-white/60 border-slate-300"
                      }`}
                    >
                      <Text className="text-slate-400 text-sm font-medium">
                        Nenhum pedido nesta etapa
                      </Text>
                    </View>
                  ) : (
                    pedidosDaColuna.map((pedido) => {
                      const expandido = cardExpandidoId === pedido.id;

                      return (
                        <TouchableOpacity
                          key={pedido.id}
                          activeOpacity={0.85}
                          onPress={() => toggleExpandir(pedido.id)}
                          className={`rounded-xl p-4 mb-3 shadow-sm border ${bgCard}`}
                        >
                          <View className="flex-row justify-between items-center mb-2">
                            <Text className="text-xs font-bold text-slate-400">
                              {pedido.codigo}
                            </Text>
                            <View className="px-2 py-0.5 rounded-md bg-emerald-500/15">
                              <Text className="text-xs font-bold text-emerald-500">
                                {pedido.valorTotal.toLocaleString("pt-BR", {
                                  style: "currency",
                                  currency: "BRL",
                                })}
                              </Text>
                            </View>
                          </View>

                          <View className="flex-row justify-between items-start">
                            <View className="flex-1 pr-2">
                              <Text
                                className={`text-base font-bold ${textoTitulo}`}
                              >
                                {pedido.maquina}
                              </Text>
                              <View className="flex-row items-center mt-1">
                                <User size={13} color="#64748b" />
                                <Text
                                  className={`text-xs ml-1.5 font-medium ${textoSub}`}
                                >
                                  {pedido.cliente} • {pedido.quantidade} un.
                                </Text>
                              </View>
                            </View>
                            <View
                              className={`p-1.5 rounded-lg ${isDark ? "bg-slate-700" : "bg-slate-100"}`}
                            >
                              {expandido ? (
                                <ChevronUp
                                  size={16}
                                  color={isDark ? "#cbd5e1" : "#475569"}
                                />
                              ) : (
                                <ChevronDown
                                  size={16}
                                  color={isDark ? "#cbd5e1" : "#475569"}
                                />
                              )}
                            </View>
                          </View>

                          {expandido && (
                            <View
                              className={`mt-3 pt-3 border-t ${isDark ? "border-slate-700" : "border-slate-100"}`}
                            >
                              <View className="flex-row items-center mb-2">
                                <Calendar
                                  size={14}
                                  color={isDark ? "#94a3b8" : "#475569"}
                                />
                                <Text
                                  className={`text-xs ml-1.5 font-semibold ${textoSub}`}
                                >
                                  Data do Pedido: {pedido.dataCriacao}
                                </Text>
                              </View>

                              {pedido.observacao ? (
                                <View
                                  className={`p-2.5 rounded-lg mb-3 ${isDark ? "bg-slate-900/70" : "bg-slate-50"}`}
                                >
                                  <Text
                                    className={`text-xs leading-relaxed ${textoSub}`}
                                  >
                                    {pedido.observacao}
                                  </Text>
                                </View>
                              ) : null}

                              <View className="flex-row gap-2 mt-1">
                                {pedido.etapa !== "Concluído" &&
                                  pedido.etapa !== "Descartado" && (
                                    <TouchableOpacity
                                      onPress={() =>
                                        mudarEtapa(
                                          pedido.id,
                                          pedido.etapa,
                                          "avancar",
                                        )
                                      }
                                      className="flex-1 bg-blue-600 py-2.5 px-3 rounded-lg flex-row items-center justify-center"
                                    >
                                      <Text className="text-white text-xs font-bold mr-1.5">
                                        Avançar Etapa
                                      </Text>
                                      <ArrowRight size={14} color="#FFF" />
                                    </TouchableOpacity>
                                  )}

                                {/* Botão de Editar Pedido */}
                                <TouchableOpacity
                                  onPress={() => abrirModalPedido(pedido)}
                                  className={`py-2.5 px-3 rounded-lg flex-row items-center justify-center border ${
                                    isDark
                                      ? "bg-slate-700/70 border-slate-600"
                                      : "bg-slate-100 border-slate-200"
                                  }`}
                                >
                                  <Edit2
                                    size={15}
                                    color={isDark ? "#e2e8f0" : "#334155"}
                                  />
                                </TouchableOpacity>

                                <TouchableOpacity
                                  onPress={() =>
                                    alterarDescarte(pedido.id, pedido.etapa)
                                  }
                                  className={`py-2.5 px-3 rounded-lg flex-row items-center justify-center ${
                                    pedido.etapa === "Descartado"
                                      ? "bg-emerald-500/20 border border-emerald-500/30 flex-1"
                                      : "bg-rose-500/15 border border-rose-500/30"
                                  }`}
                                >
                                  {pedido.etapa === "Descartado" ? (
                                    <>
                                      <RotateCcw size={14} color="#10b981" />
                                      <Text className="text-emerald-500 text-xs font-bold ml-1.5">
                                        Restaurar para A Fazer
                                      </Text>
                                    </>
                                  ) : (
                                    <Trash2 size={15} color="#f43f5e" />
                                  )}
                                </TouchableOpacity>
                              </View>
                            </View>
                          )}
                        </TouchableOpacity>
                      );
                    })
                  )}
                </ScrollView>
              </View>
            );
          })}
        </ScrollView>
      )}

      {/* Botão Flutuante (FAB) */}
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => abrirModalPedido(null)}
        className="absolute bottom-6 right-6 w-14 h-14 bg-blue-600 rounded-full items-center justify-center shadow-lg elevation-5"
      >
        <Plus color="#FFFFFF" size={28} />
      </TouchableOpacity>

      {/* Modal de Cadastro / Edição de Pedido */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          className="flex-1 justify-end bg-black/60"
        >
          <View className={`rounded-t-3xl p-6 shadow-2xl max-h-[90%] ${bgModal}`}>
            <View className="flex-row justify-between items-center mb-4">
              <View className="flex-row items-center">
                <View className="bg-blue-500/15 p-2 rounded-xl mr-3">
                  <Package size={20} color="#3b82f6" />
                </View>
                <Text className={`text-xl font-bold ${textoTitulo}`}>
                  {pedidoEditando
                    ? `Editar ${pedidoEditando.codigo}`
                    : "Novo Pedido de Produção"}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setModalVisible(false)}
                className={`p-2 rounded-full ${isDark ? "bg-slate-800" : "bg-slate-100"}`}
              >
                <X size={20} color={isDark ? "#cbd5e1" : "#475569"} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Seleção de Máquina cadastrada na Web */}
              <Text className={`text-sm font-semibold mb-1.5 ${textoSub}`}>
                Máquina Cadastrada *
              </Text>
              {listaProdutos.length === 0 ? (
                <View
                  className={`border border-dashed rounded-xl p-3.5 mb-3.5 ${
                    isDark
                      ? "bg-slate-800/50 border-slate-700"
                      : "bg-slate-50 border-slate-300"
                  }`}
                >
                  <Text className={`text-xs ${textoSub}`}>
                    Nenhuma máquina cadastrada no catálogo Web ainda.
                  </Text>
                </View>
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  className="mb-3.5"
                >
                  {listaProdutos.map((prod) => {
                    const selecionado = novaMaquina === prod.nome;
                    return (
                      <TouchableOpacity
                        key={prod.id}
                        activeOpacity={0.8}
                        onPress={() => setNovaMaquina(prod.nome)}
                        className={`px-3.5 py-2.5 rounded-xl mr-2 border flex-row items-center ${
                          selecionado
                            ? "bg-blue-600 border-blue-600"
                            : isDark
                              ? "bg-slate-800 border-slate-700"
                              : "bg-slate-50 border-slate-200"
                        }`}
                      >
                        <Wrench
                          size={14}
                          color={selecionado ? "#FFFFFF" : "#3b82f6"}
                        />
                        <View className="ml-2">
                          <Text
                            className={`text-xs font-bold ${
                              selecionado ? "text-white" : textoTitulo
                            }`}
                          >
                            {prod.nome}
                          </Text>
                          {prod.codigo ? (
                            <Text
                              className={`text-[10px] ${
                                selecionado ? "text-blue-100" : textoSub
                              }`}
                            >
                              {prod.codigo}
                            </Text>
                          ) : null}
                        </View>
                        {selecionado && (
                          <View className="ml-2">
                            <Check size={14} color="#FFFFFF" />
                          </View>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}

              <Text className={`text-sm font-semibold mb-1 ${textoSub}`}>
                Cliente Vinculado *
              </Text>
              {listaClientes.length > 0 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  className="mb-2"
                >
                  {listaClientes.map((cli) => {
                    const selecionado = novoCliente === cli.nome;
                    return (
                      <TouchableOpacity
                        key={cli.id}
                        onPress={() => setNovoCliente(cli.nome)}
                        className={`px-3 py-1.5 rounded-full mr-2 border ${
                          selecionado
                            ? "bg-blue-600 border-blue-600"
                            : isDark
                              ? "bg-slate-800 border-slate-700"
                              : "bg-slate-100 border-slate-200"
                        }`}
                      >
                        <Text
                          className={`text-xs font-semibold ${
                            selecionado ? "text-white" : textoSub
                          }`}
                        >
                          {cli.nome}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}
              <TextInput
                placeholder="Selecione acima ou digite o cliente..."
                placeholderTextColor="#64748b"
                value={novoCliente}
                onChangeText={setNovoCliente}
                className={`border rounded-xl px-4 py-3 mb-3.5 ${bgInput}`}
              />

              <View className="flex-row gap-3 mb-3.5">
                <View className="flex-1">
                  <Text className={`text-sm font-semibold mb-1 ${textoSub}`}>
                    Quantidade
                  </Text>
                  <TextInput
                    placeholder="1"
                    placeholderTextColor="#64748b"
                    keyboardType="numeric"
                    value={novaQuantidade}
                    onChangeText={setNovaQuantidade}
                    className={`border rounded-xl px-4 py-3 ${bgInput}`}
                  />
                </View>

                <View className="flex-1">
                  <Text className={`text-sm font-semibold mb-1 ${textoSub}`}>
                    Valor Total (R$)
                  </Text>
                  <TextInput
                    placeholder="0,00"
                    placeholderTextColor="#64748b"
                    keyboardType="numeric"
                    value={novoValor}
                    onChangeText={(texto) =>
                      setNovoValor(formatarMoedaInput(texto))
                    }
                    className={`border rounded-xl px-4 py-3 ${bgInput}`}
                  />
                </View>
              </View>

              <Text className={`text-sm font-semibold mb-1 ${textoSub}`}>
                Especificações / Observação
              </Text>
              <TextInput
                placeholder="Ex: Motor trifásico, acabamento reforçado..."
                placeholderTextColor="#64748b"
                value={novaObs}
                onChangeText={setNovaObs}
                className={`border rounded-xl px-4 py-3 mb-6 ${bgInput}`}
              />

              <View className="flex-row gap-3 pb-2">
                <TouchableOpacity
                  onPress={() => setModalVisible(false)}
                  disabled={salvando}
                  className={`flex-1 py-3.5 rounded-xl items-center ${
                    isDark ? "bg-slate-800" : "bg-slate-100"
                  }`}
                >
                  <Text className={`font-semibold ${textoSub}`}>Cancelar</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleSalvarPedido}
                  disabled={salvando}
                  className="flex-1 py-3.5 rounded-xl bg-blue-600 items-center"
                >
                  <Text className="font-bold text-white">
                    {salvando
                      ? "Salvando..."
                      : pedidoEditando
                        ? "Atualizar Pedido"
                        : "Criar Pedido"}
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}