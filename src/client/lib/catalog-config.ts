export type CatalogKind = 'services' | 'products'

export interface CatalogCopy {
  title: string
  description: string
  newButton: string
  formTitleCreate: string
  formTitleEdit: string
  emptyTitle: string
  emptyDescription: string
  createdMessage: string
  updatedMessage: string
  deletedMessage: string
  deleteTitle: string
  deletePrompt: (name: string) => string
}

export const CATALOG_COPY: Record<CatalogKind, CatalogCopy> = {
  services: {
    title: 'Serviços',
    description: 'Cadastre os serviços oferecidos e seus preços.',
    newButton: 'Novo serviço',
    formTitleCreate: 'Novo serviço',
    formTitleEdit: 'Editar serviço',
    emptyTitle: 'Nenhum serviço cadastrado ainda.',
    emptyDescription:
      'Adicione o primeiro serviço para que os clientes possam vê-lo na página pública.',
    createdMessage: 'Serviço adicionado com sucesso.',
    updatedMessage: 'Serviço atualizado com sucesso.',
    deletedMessage: 'Serviço excluído com sucesso.',
    deleteTitle: 'Excluir serviço',
    deletePrompt: (name) =>
      `Excluir "${name}"? O serviço deixará de aparecer na página pública. Esta ação não pode ser desfeita.`,
  },
  products: {
    title: 'Produtos',
    description: 'Cadastre os produtos disponíveis, seus preços e fotos.',
    newButton: 'Novo produto',
    formTitleCreate: 'Novo produto',
    formTitleEdit: 'Editar produto',
    emptyTitle: 'Nenhum produto cadastrado ainda.',
    emptyDescription:
      'Adicione o primeiro produto para que os clientes possam vê-lo na página pública.',
    createdMessage: 'Produto adicionado com sucesso.',
    updatedMessage: 'Produto atualizado com sucesso.',
    deletedMessage: 'Produto excluído com sucesso.',
    deleteTitle: 'Excluir produto',
    deletePrompt: (name) =>
      `Excluir "${name}"? O produto deixará de aparecer na página pública. Esta ação não pode ser desfeita.`,
  },
}
