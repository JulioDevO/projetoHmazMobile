import {
  Building2,
  Edit2,
  MapPin,
  Moon,
  PackageCheck,
  Plus,
  Search,
  Sun,
  Users,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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

function formatarCpfCnpj(valor: string): string {
  const numeros = valor.replace(/\D/g, "").slice(0, 14);
  if (numeros.length <= 11) {
    return numeros
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  }
  return numeros
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

interface Cliente {
  id: number;
  nome: string;
  documento?: string;
  email?: string;
  cidade?: string;
  totalPedidos: number;
}

export default function ClientesScreen() {
  const { isDark, toggleTheme } = useGlobalTheme();
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [busca, setBusca] = useState<string>("");

  // Estados do Modal (Criar / Editar)
  const [modalVisible, setModalVisible] = useState<boolean>(false);
  const [clienteEditando, setClienteEditando] = useState<Cliente | null>(null);
  const [nome, setNome] = useState<string>("");
  const [documento, setDocumento] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [cidade, setCidade] = useState<string>("");
  const [salvando, setSalvando] = useState<boolean>(false);

  const carregarClientes = useCallback(async () => {
    try {
      let { data: clientesData, error: errClientes } = await supabase
        .from("clientes")
        .select("*")
        .order("nome", { ascending: true });

      if (errClientes) {
        const fallback = await supabase
          .from("clientes")
          .select("*")
          .order("id", { ascending: true });

        if (fallback.error) {
          throw fallback.error;
        } else {
          clientesData = fallback.data;
        }
      }

      const { data: pedidosData } = await supabase
        .from("pedidos")
        .select("cliente, status");

      const clientesComContagem: Cliente[] = (clientesData || []).map(
        (c: any) => {
          const nomeCliente =
            c.nome ||
            c.razao_social ||
            c.nome_fantasia ||
            c.cliente ||
            "Sem nome";
          const docBruto = c.documento || c.cpf_cnpj || c.cnpj || c.cpf || "";
          const docCliente = docBruto ? formatarCpfCnpj(String(docBruto)) : "";
          const emailCliente = c.email || "";
          const cidadeCliente = c.cidade || "";

          const contagemConcluidos = (pedidosData || []).filter(
            (p: any) =>
              (p.cliente === nomeCliente ||
                p.cliente === String(c.id) ||
                p.cliente === c.nome) &&
              (p.status === "Concluído" || p.status === "Concluido"),
          ).length;

          return {
            id: c.id,
            nome: nomeCliente,
            documento: docCliente,
            email: emailCliente,
            cidade: cidadeCliente,
            totalPedidos: contagemConcluidos,
          };
        },
      );

      clientesComContagem.sort((a, b) => b.totalPedidos - a.totalPedidos);
      setClientes(clientesComContagem);
    } catch (err: any) {
      console.error("Erro ao carregar clientes:", err?.message || err);
      Alert.alert(
        "Erro de conexão",
        "Não foi possível carregar os clientes do Supabase.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    carregarClientes();
  }, [carregarClientes]);

  const onRefresh = () => {
    setRefreshing(true);
    carregarClientes();
  };

  const abrirModal = (cliente: Cliente | null = null) => {
    if (cliente) {
      setClienteEditando(cliente);
      setNome(cliente.nome || "");
      setDocumento(cliente.documento ? formatarCpfCnpj(cliente.documento) : "");
      setEmail(cliente.email || "");
      setCidade(cliente.cidade || "");
    } else {
      setClienteEditando(null);
      setNome("");
      setDocumento("");
      setEmail("");
      setCidade("");
    }
    setModalVisible(true);
  };

  const handleSalvarCliente = async () => {
    if (!nome.trim()) {
      Alert.alert("Campo obrigatório", "Informe o nome da empresa ou cliente.");
      return;
    }

    setSalvando(true);
    try {
      const payload = {
        nome: nome.trim(),
        documento: documento.trim() ? formatarCpfCnpj(documento.trim()) : null,
        email: email.trim() || null,
        cidade: cidade.trim() || null,
      };

      if (clienteEditando) {
        const { error } = await supabase
          .from("clientes")
          .update(payload)
          .eq("id", clienteEditando.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("clientes").insert([payload]);
        if (error) throw error;
      }

      setModalVisible(false);
      await carregarClientes();
    } catch (err: any) {
      console.error("Erro ao salvar cliente:", err.message);
      Alert.alert(
        "Erro ao salvar",
        err.message || "Não foi possível guardar os dados do cliente.",
      );
    } finally {
      setSalvando(false);
    }
  };

  const clientesFiltrados = clientes.filter(
    (c) =>
      c.nome.toLowerCase().includes(busca.toLowerCase()) ||
      (c.documento && c.documento.includes(busca)) ||
      `#cli-${c.id}`.includes(busca.toLowerCase()),
  );

  // Classes dinâmicas do Tema Global
  const bgTela = isDark ? "bg-slate-950" : "bg-slate-100";
  const bgCard = isDark
    ? "bg-slate-900 border-slate-800"
    : "bg-white border-slate-200";
  const textoTitulo = isDark ? "text-white" : "text-slate-800";
  const textoSub = isDark ? "text-slate-400" : "text-slate-500";
  const bgModal = isDark ? "bg-slate-900" : "bg-white";
  const bgInput = isDark
    ? "bg-slate-800 border-slate-700 text-white"
    : "bg-slate-50 border-slate-200 text-slate-800";

  return (
    <View className={`flex-1 ${bgTela}`}>
      {/* Cabeçalho */}
      <View className="bg-slate-900 pt-12 pb-5 px-6 rounded-b-3xl shadow-md">
        <View className="flex-row justify-between items-center mb-4">
          <View>
            <Text className="text-slate-400 text-xs font-semibold uppercase tracking-wider">
              Carteira Comercial • Hmaz
            </Text>
            <Text className="text-white text-2xl font-bold mt-0.5">
              Clientes
            </Text>
          </View>

          <View className="flex-row items-center gap-2.5">
            <View className="bg-blue-600/20 border border-blue-500/30 px-3 py-1.5 rounded-full">
              <Text className="text-blue-400 text-xs font-bold">
                {clientes.length} Empresas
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

        {/* Barra de Pesquisa */}
        <View className="flex-row items-center bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5">
          <Search size={18} color="#94a3b8" />
          <TextInput
            placeholder="Pesquisar cliente por nome ou CNPJ..."
            placeholderTextColor="#64748b"
            value={busca}
            onChangeText={setBusca}
            className="flex-1 text-white text-sm ml-2.5"
          />
          {busca.length > 0 && (
            <TouchableOpacity onPress={() => setBusca("")}>
              <X size={16} color="#94a3b8" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#2563eb" />
          <Text className={`mt-3 text-sm font-medium ${textoSub}`}>
            Carregando clientes do banco...
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#2563eb"
            />
          }
        >
          {clientesFiltrados.length === 0 ? (
            <View
              className={`rounded-2xl p-8 items-center justify-center border border-dashed mt-4 ${
                isDark
                  ? "bg-slate-900/50 border-slate-800"
                  : "bg-white border-slate-300"
              }`}
            >
              <Users size={32} color="#64748b" />
              <Text className={`text-base font-semibold mt-3 ${textoTitulo}`}>
                Nenhum cliente encontrado
              </Text>
              <Text className={`text-xs text-center mt-1 ${textoSub}`}>
                {busca
                  ? "Tente buscar por outro nome ou CNPJ."
                  : "Cadastre um novo cliente no botão abaixo."}
              </Text>
            </View>
          ) : (
            clientesFiltrados.map((cliente) => (
              <View
                key={cliente.id}
                className={`rounded-2xl p-4 mb-3 border shadow-sm ${bgCard}`}
              >
                <View className="flex-row justify-between items-start">
                  <View className="flex-row items-start flex-1 pr-2">
                    <View
                      className={`p-2.5 rounded-xl mr-3 ${
                        isDark ? "bg-slate-800" : "bg-blue-50"
                      }`}
                    >
                      <Building2 size={20} color="#3b82f6" />
                    </View>
                    <View className="flex-1">
                      <Text className={`text-base font-bold ${textoTitulo}`}>
                        {cliente.nome}
                      </Text>
                      <Text className={`text-xs mt-0.5 ${textoSub}`}>
                        {cliente.documento || "CNPJ não informado"}
                      </Text>
                      {cliente.email ? (
                        <Text className={`text-xs mt-0.5 ${textoSub}`}>
                          {cliente.email}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  <TouchableOpacity
                    onPress={() => abrirModal(cliente)}
                    className={`p-2 rounded-xl ${
                      isDark ? "bg-slate-800" : "bg-slate-100"
                    }`}
                  >
                    <Edit2 size={16} color={isDark ? "#cbd5e1" : "#475569"} />
                  </TouchableOpacity>
                </View>

                <View
                  className={`flex-row justify-between items-center mt-3 pt-3 border-t ${
                    isDark ? "border-slate-800" : "border-slate-100"
                  }`}
                >
                  <View className="flex-row items-center">
                    <MapPin size={14} color="#64748b" />
                    <Text className={`text-xs ml-1.5 font-medium ${textoSub}`}>
                      {cliente.cidade || "Cidade não informada"}
                    </Text>
                  </View>

                  <View className="flex-row items-center bg-emerald-500/15 px-2.5 py-1 rounded-full">
                    <PackageCheck size={13} color="#10b981" />
                    <Text className="text-emerald-500 text-xs font-bold ml-1">
                      {cliente.totalPedidos}{" "}
                      {cliente.totalPedidos === 1 ? "concluído" : "concluídos"}
                    </Text>
                  </View>
                </View>
              </View>
            ))
          )}
        </ScrollView>
      )}

      {/* Botão Flutuante (FAB) */}
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => abrirModal()}
        className="absolute bottom-6 right-6 w-14 h-14 bg-blue-600 rounded-full items-center justify-center shadow-lg elevation-5"
      >
        <Plus color="#FFFFFF" size={28} />
      </TouchableOpacity>

      {/* Modal de Criar / Editar Cliente */}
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
          <View className={`rounded-t-3xl p-6 shadow-2xl ${bgModal}`}>
            <View className="flex-row justify-between items-center mb-5">
              <View className="flex-row items-center">
                <View className="bg-blue-500/15 p-2 rounded-xl mr-3">
                  <Building2 size={20} color="#3b82f6" />
                </View>
                <Text className={`text-xl font-bold ${textoTitulo}`}>
                  {clienteEditando ? "Editar Cliente" : "Novo Cliente"}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setModalVisible(false)}
                className={`p-2 rounded-full ${isDark ? "bg-slate-800" : "bg-slate-100"}`}
              >
                <X size={20} color={isDark ? "#cbd5e1" : "#475569"} />
              </TouchableOpacity>
            </View>

            <Text className={`text-sm font-semibold mb-1 ${textoSub}`}>
              Nome da Empresa *
            </Text>
            <TextInput
              placeholder="Ex: Indústria Hmaz"
              placeholderTextColor="#64748b"
              value={nome}
              onChangeText={setNome}
              className={`border rounded-xl px-4 py-3 mb-3.5 ${bgInput}`}
            />

            <Text className={`text-sm font-semibold mb-1 ${textoSub}`}>
              CNPJ / CPF
            </Text>
            <TextInput
              placeholder="00.000.000/0001-00"
              placeholderTextColor="#64748b"
              keyboardType="numeric"
              maxLength={18}
              value={documento}
              onChangeText={(texto) => setDocumento(formatarCpfCnpj(texto))}
              className={`border rounded-xl px-4 py-3 mb-3.5 ${bgInput}`}
            />

            <Text className={`text-sm font-semibold mb-1 ${textoSub}`}>
              E-mail
            </Text>
            <TextInput
              placeholder="contato@empresa.com"
              placeholderTextColor="#64748b"
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={setEmail}
              className={`border rounded-xl px-4 py-3 mb-3.5 ${bgInput}`}
            />

            <Text className={`text-sm font-semibold mb-1 ${textoSub}`}>
              Cidade
            </Text>
            <TextInput
              placeholder="Ex: Campina Grande"
              placeholderTextColor="#64748b"
              value={cidade}
              onChangeText={setCidade}
              className={`border rounded-xl px-4 py-3 mb-6 ${bgInput}`}
            />

            <View className="flex-row gap-3">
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
                onPress={handleSalvarCliente}
                disabled={salvando}
                className="flex-1 py-3.5 rounded-xl bg-blue-600 items-center"
              >
                <Text className="font-bold text-white">
                  {salvando
                    ? "Salvando..."
                    : clienteEditando
                      ? "Atualizar"
                      : "Salvar Cliente"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
