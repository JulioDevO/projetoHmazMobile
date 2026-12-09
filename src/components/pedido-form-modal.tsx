import {
  Check,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  Search,
  UserPlus,
  X,
} from "lucide-react-native";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../lib/supabase";

export type Opcao = { id: number; nome: string };

export type PedidoEditavel = {
  id: number;
  codigo: string;
  maquina: string;
  cliente: string;
  quantidade: number;
  valorTotal: number;
  observacao?: string;
};

type Props = {
  visible: boolean;
  isDark: boolean;
  pedido: PedidoEditavel | null;
  clientes: Opcao[];
  produtos: Opcao[];
  onClose: () => void;
  onSalvo: (idPedido: number) => void;
  onClienteCriado: (cliente: Opcao) => void;
};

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

const normalizar = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

export function PedidoFormModal({
  visible,
  isDark,
  pedido,
  clientes,
  produtos,
  onClose,
  onSalvo,
  onClienteCriado,
}: Props) {
  const [produto, setProduto] = useState(pedido?.maquina ?? "");
  const [listaProdutosAberta, setListaProdutosAberta] = useState(false);
  const [buscaProduto, setBuscaProduto] = useState("");

  const [cliente, setCliente] = useState(pedido?.cliente ?? "");
  const [quantidade, setQuantidade] = useState(pedido?.quantidade || 1);
  const [valor, setValor] = useState(() =>
    pedido?.valorTotal
      ? pedido.valorTotal.toLocaleString("pt-BR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : "",
  );
  const [obs, setObs] = useState(pedido?.observacao ?? "");
  const [mostrarObs, setMostrarObs] = useState(!!pedido?.observacao);
  const [salvando, setSalvando] = useState(false);

  const [listaClientesAberta, setListaClientesAberta] = useState(false);
  const [busca, setBusca] = useState("");
  const [novoClienteAberto, setNovoClienteAberto] = useState(false);
  const [novoClienteNome, setNovoClienteNome] = useState("");
  const [novoClienteCidade, setNovoClienteCidade] = useState("");
  const [salvandoCliente, setSalvandoCliente] = useState(false);

  const cores = {
    sheet: isDark ? "bg-slate-900" : "bg-white",
    titulo: isDark ? "text-white" : "text-slate-900",
    rotulo: isDark ? "text-slate-400" : "text-slate-500",
    campo: isDark
      ? "bg-slate-800 border-slate-700 text-white"
      : "bg-slate-50 border-slate-200 text-slate-900",
    icone: isDark ? "#cbd5e1" : "#475569",
  };

  const produtosFiltrados = buscaProduto
    ? produtos.filter((p) => normalizar(p.nome).includes(normalizar(buscaProduto)))
    : produtos;

  const selecionarProduto = (nome: string) => {
    setProduto(nome);
    setListaProdutosAberta(false);
    setBuscaProduto("");
  };

  const clientesFiltrados = busca
    ? clientes.filter((c) => normalizar(c.nome).includes(normalizar(busca)))
    : clientes;

  const selecionarCliente = (nome: string) => {
    setCliente(nome);
    setListaClientesAberta(false);
    setBusca("");
  };

  const salvarNovoCliente = async () => {
    const nome = novoClienteNome.trim();
    if (!nome) {
      Alert.alert("Nome obrigatório", "Informe o nome do cliente.");
      return;
    }
    const existente = clientes.find((c) => normalizar(c.nome) === normalizar(nome));
    if (existente) {
      selecionarCliente(existente.nome);
      setNovoClienteAberto(false);
      return;
    }

    setSalvandoCliente(true);
    try {
      const { data, error } = await supabase
        .from("clientes")
        .insert([{ nome, cidade: novoClienteCidade.trim() || null }])
        .select("id, nome")
        .single();
      if (error) throw error;
      onClienteCriado({ id: data.id, nome: data.nome });
      selecionarCliente(data.nome);
      setNovoClienteAberto(false);
      setNovoClienteNome("");
      setNovoClienteCidade("");
    } catch (err: any) {
      Alert.alert("Erro", err?.message || "Não foi possível cadastrar o cliente.");
    } finally {
      setSalvandoCliente(false);
    }
  };

  const salvar = async () => {
    if (!produto.trim() || !cliente.trim()) {
      Alert.alert("Faltam dados", "Selecione uma máquina cadastrada e um cliente.");
      return;
    }

    setSalvando(true);
    try {
      const valorNumerico = converterMoedaParaNumero(valor);
      const dados = {
        cliente: cliente.trim(),
        produto: produto.trim(),
        quantidade,
        valor_total: valorNumerico,
        valor_parcela: valorNumerico,
        observacao: obs.trim() || null,
      };

      if (pedido) {
        const { error } = await supabase.from("pedidos").update(dados).eq("id", pedido.id);
        if (error) throw error;
        onSalvo(pedido.id);
      } else {
        const { data, error } = await supabase
          .from("pedidos")
          .insert([
            {
              ...dados,
              status: "Pendente",
              condicao_pagamento: "a_vista",
              num_parcelas: 1,
            },
          ])
          .select("id")
          .single();
        if (error) throw error;
        onSalvo(data.id);
      }
    } catch (err: any) {
      Alert.alert("Erro ao salvar", err?.message || "Não foi possível salvar o pedido.");
    } finally {
      setSalvando(false);
    }
  };

  const rotulo = (texto: string) => (
    <Text className={`text-xs font-semibold uppercase tracking-wider mb-2 ${cores.rotulo}`}>
      {texto}
    </Text>
  );

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1 justify-end"
      >
        <Pressable
          onPress={onClose}
          accessibilityLabel="Fechar"
          style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.5)" }]}
        />

        <View className={`rounded-t-3xl pt-2 ${cores.sheet}`} style={{ maxHeight: "92%" }}>
          <View className="items-center mb-2">
            <View className={`w-10 h-1 rounded-full ${isDark ? "bg-slate-700" : "bg-slate-300"}`} />
          </View>

          <View className="flex-row justify-between items-center px-6 pb-3">
            <Text className={`text-xl font-bold ${cores.titulo}`}>
              {pedido ? `Editar ${pedido.codigo}` : "Novo pedido"}
            </Text>
            <TouchableOpacity
              onPress={onClose}
              accessibilityLabel="Fechar"
              className={`p-2 rounded-full ${isDark ? "bg-slate-800" : "bg-slate-100"}`}
            >
              <X size={18} color={cores.icone} />
            </TouchableOpacity>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 12 }}
          >
            {/* Máquina / Produto (menu suspenso exclusivo do catálogo do banco) */}
            {rotulo("Máquina / Produto")}
            <TouchableOpacity
              onPress={() => {
                setListaProdutosAberta((v) => !v);
                setListaClientesAberta(false);
              }}
              accessibilityRole="combobox"
              accessibilityState={{ expanded: listaProdutosAberta }}
              className={`flex-row items-center justify-between border rounded-xl px-4 py-3 ${cores.campo}`}
            >
              <Text
                className={`text-base ${
                  produto ? (isDark ? "text-white" : "text-slate-900") : "text-slate-400"
                }`}
                numberOfLines={1}
              >
                {produto || "Selecionar máquina / produto"}
              </Text>
              {listaProdutosAberta ? (
                <ChevronUp size={18} color={cores.icone} />
              ) : (
                <ChevronDown size={18} color={cores.icone} />
              )}
            </TouchableOpacity>

            {listaProdutosAberta && (
              <View
                className={`mt-2 rounded-xl border overflow-hidden ${
                  isDark ? "border-slate-700 bg-slate-800" : "border-slate-200 bg-white"
                }`}
              >
                {produtos.length > 6 && (
                  <View
                    className={`flex-row items-center px-3 border-b ${
                      isDark ? "border-slate-700" : "border-slate-100"
                    }`}
                  >
                    <Search size={15} color="#94a3b8" />
                    <TextInput
                      placeholder="Buscar máquina"
                      placeholderTextColor="#94a3b8"
                      value={buscaProduto}
                      onChangeText={setBuscaProduto}
                      className={`flex-1 px-2 py-2.5 ${isDark ? "text-white" : "text-slate-900"}`}
                    />
                  </View>
                )}
                <ScrollView
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                  style={{ maxHeight: 220 }}
                >
                  {produtosFiltrados.length === 0 ? (
                    <Text className={`text-sm px-4 py-3 ${cores.rotulo}`}>
                      {produtos.length === 0
                        ? "Nenhuma máquina cadastrada no sistema Web"
                        : "Nenhuma máquina encontrada"}
                    </Text>
                  ) : (
                    produtosFiltrados.map((p) => {
                      const ativo = p.nome === produto;
                      return (
                        <TouchableOpacity
                          key={p.id}
                          onPress={() => selecionarProduto(p.nome)}
                          className={`flex-row items-center justify-between px-4 py-3 ${
                            ativo ? "bg-blue-500/10" : ""
                          }`}
                        >
                          <Text
                            className={`text-base ${
                              ativo
                                ? "text-blue-600 font-semibold"
                                : isDark
                                  ? "text-slate-200"
                                  : "text-slate-800"
                            }`}
                          >
                            {p.nome}
                          </Text>
                          {ativo && <Check size={16} color="#2563eb" />}
                        </TouchableOpacity>
                      );
                    })
                  )}
                </ScrollView>
              </View>
            )}

            {/* Cliente */}
            <View className="flex-row justify-between items-center mt-4 mb-2">
              <Text className={`text-xs font-semibold uppercase tracking-wider ${cores.rotulo}`}>
                Cliente
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setNovoClienteAberto((v) => !v);
                  setListaClientesAberta(false);
                  setListaProdutosAberta(false);
                }}
                className="flex-row items-center px-2.5 py-1 rounded-full bg-blue-500/10"
              >
                <UserPlus size={13} color="#2563eb" />
                <Text className="text-xs font-semibold text-blue-600 ml-1">Novo cliente</Text>
              </TouchableOpacity>
            </View>

            {novoClienteAberto ? (
              <View
                className={`rounded-xl border p-3 ${
                  isDark ? "border-blue-500/30 bg-blue-500/10" : "border-blue-200 bg-blue-50"
                }`}
              >
                <TextInput
                  placeholder="Nome do cliente"
                  placeholderTextColor="#94a3b8"
                  value={novoClienteNome}
                  onChangeText={setNovoClienteNome}
                  autoFocus
                  className={`border rounded-lg px-3 py-2.5 mb-2 ${cores.campo}`}
                />
                <TextInput
                  placeholder="Cidade (opcional)"
                  placeholderTextColor="#94a3b8"
                  value={novoClienteCidade}
                  onChangeText={setNovoClienteCidade}
                  className={`border rounded-lg px-3 py-2.5 mb-3 ${cores.campo}`}
                />
                <View className="flex-row gap-2">
                  <TouchableOpacity
                    onPress={() => setNovoClienteAberto(false)}
                    className={`flex-1 py-2.5 rounded-lg items-center ${
                      isDark ? "bg-slate-800" : "bg-white"
                    }`}
                  >
                    <Text className={`text-sm font-semibold ${cores.rotulo}`}>Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={salvarNovoCliente}
                    disabled={salvandoCliente}
                    className="flex-1 py-2.5 rounded-lg items-center bg-blue-600"
                  >
                    {salvandoCliente ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Text className="text-sm font-bold text-white">Cadastrar</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <>
                <TouchableOpacity
                  onPress={() => {
                    setListaClientesAberta((v) => !v);
                    setListaProdutosAberta(false);
                  }}
                  accessibilityRole="combobox"
                  accessibilityState={{ expanded: listaClientesAberta }}
                  className={`flex-row items-center justify-between border rounded-xl px-4 py-3 ${cores.campo}`}
                >
                  <Text
                    className={`text-base ${
                      cliente ? (isDark ? "text-white" : "text-slate-900") : "text-slate-400"
                    }`}
                    numberOfLines={1}
                  >
                    {cliente || "Selecionar cliente"}
                  </Text>
                  {listaClientesAberta ? (
                    <ChevronUp size={18} color={cores.icone} />
                  ) : (
                    <ChevronDown size={18} color={cores.icone} />
                  )}
                </TouchableOpacity>

                {listaClientesAberta && (
                  <View
                    className={`mt-2 rounded-xl border overflow-hidden ${
                      isDark ? "border-slate-700 bg-slate-800" : "border-slate-200 bg-white"
                    }`}
                  >
                    {clientes.length > 6 && (
                      <View
                        className={`flex-row items-center px-3 border-b ${
                          isDark ? "border-slate-700" : "border-slate-100"
                        }`}
                      >
                        <Search size={15} color="#94a3b8" />
                        <TextInput
                          placeholder="Buscar cliente"
                          placeholderTextColor="#94a3b8"
                          value={busca}
                          onChangeText={setBusca}
                          className={`flex-1 px-2 py-2.5 ${isDark ? "text-white" : "text-slate-900"}`}
                        />
                      </View>
                    )}
                    <ScrollView
                      nestedScrollEnabled
                      keyboardShouldPersistTaps="handled"
                      style={{ maxHeight: 220 }}
                    >
                      {clientesFiltrados.length === 0 ? (
                        <Text className={`text-sm px-4 py-3 ${cores.rotulo}`}>
                          Nenhum cliente encontrado
                        </Text>
                      ) : (
                        clientesFiltrados.map((c) => {
                          const ativo = c.nome === cliente;
                          return (
                            <TouchableOpacity
                              key={c.id}
                              onPress={() => selecionarCliente(c.nome)}
                              className={`flex-row items-center justify-between px-4 py-3 ${
                                ativo ? "bg-blue-500/10" : ""
                              }`}
                            >
                              <Text
                                className={`text-base ${
                                  ativo
                                    ? "text-blue-600 font-semibold"
                                    : isDark
                                      ? "text-slate-200"
                                      : "text-slate-800"
                                }`}
                              >
                                {c.nome}
                              </Text>
                              {ativo && <Check size={16} color="#2563eb" />}
                            </TouchableOpacity>
                          );
                        })
                      )}
                    </ScrollView>
                  </View>
                )}
              </>
            )}

            {/* Quantidade e valor */}
            <View className="flex-row gap-3 mt-5">
              <View>
                {rotulo("Qtd.")}
                <View className={`flex-row items-center border rounded-xl ${cores.campo}`}>
                  <TouchableOpacity
                    onPress={() => setQuantidade((q) => Math.max(1, q - 1))}
                    accessibilityLabel="Diminuir quantidade"
                    className="px-3 py-3"
                  >
                    <Minus size={16} color={cores.icone} />
                  </TouchableOpacity>
                  <Text
                    className={`text-base font-bold w-8 text-center ${
                      isDark ? "text-white" : "text-slate-900"
                    }`}
                  >
                    {quantidade}
                  </Text>
                  <TouchableOpacity
                    onPress={() => setQuantidade((q) => Math.min(999, q + 1))}
                    accessibilityLabel="Aumentar quantidade"
                    className="px-3 py-3"
                  >
                    <Plus size={16} color={cores.icone} />
                  </TouchableOpacity>
                </View>
              </View>

              <View className="flex-1">
                {rotulo("Valor total")}
                <View className={`flex-row items-center border rounded-xl px-4 ${cores.campo}`}>
                  <Text className={`text-base mr-1 ${cores.rotulo}`}>R$</Text>
                  <TextInput
                    placeholder="0,00"
                    placeholderTextColor="#94a3b8"
                    keyboardType="numeric"
                    value={valor}
                    onChangeText={(t) => setValor(formatarMoedaInput(t))}
                    className={`flex-1 py-3 text-base ${isDark ? "text-white" : "text-slate-900"}`}
                  />
                </View>
              </View>
            </View>

            {/* Observação (opcional) */}
            {mostrarObs ? (
              <View className="mt-5">
                {rotulo("Observação")}
                <TextInput
                  placeholder="Ex.: motor trifásico"
                  placeholderTextColor="#94a3b8"
                  value={obs}
                  onChangeText={setObs}
                  multiline
                  style={{ minHeight: 64, textAlignVertical: "top" }}
                  className={`border rounded-xl px-4 py-3 ${cores.campo}`}
                />
              </View>
            ) : (
              <TouchableOpacity onPress={() => setMostrarObs(true)} className="mt-4 self-start py-1">
                <Text className="text-sm font-semibold text-blue-600">+ Adicionar observação</Text>
              </TouchableOpacity>
            )}
          </ScrollView>

          <View className={`px-6 pt-3 ${Platform.OS === "ios" ? "pb-9" : "pb-6"}`}>
            <TouchableOpacity
              onPress={salvar}
              disabled={salvando}
              className={`py-4 rounded-2xl items-center ${salvando ? "bg-blue-400" : "bg-blue-600"}`}
            >
              {salvando ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text className="font-bold text-white text-base">
                  {pedido ? "Salvar alterações" : "Criar pedido"}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
