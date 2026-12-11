export const PortuguesePtLang = {
  id: 'portuguese_pt',
  tokens: {
    /**
     * Questionnaire alerts ( notifications bell )
     */
    'LNG_TEAM_NOTIFICATION_QUESTIONNAIRE_ALERT_TITLE': 'Alerta de sintomas',
    'LNG_TEAM_NOTIFICATION_QUESTIONNAIRE_ALERT_OPEN_RECORD': 'Abrir registro',
    'LNG_TEAM_NOTIFICATION_QUESTIONNAIRE_ALERT_QUESTION': 'Pergunta',
    'LNG_TEAM_NOTIFICATION_QUESTIONNAIRE_ALERT_RECORD_TYPE_CASE': 'Caso',
    'LNG_TEAM_NOTIFICATION_QUESTIONNAIRE_ALERT_RECORD_TYPE_CONTACT': 'Contato',
    'LNG_TEAM_NOTIFICATION_QUESTIONNAIRE_ALERT_RECORD_TYPE_EVENT': 'Evento',
    'LNG_TEAM_NOTIFICATION_QUESTIONNAIRE_ALERT_RECORD_TYPE_FOLLOW_UP': 'Acompanhamento',
    'LNG_TEAM_NOTIFICATION_QUESTIONNAIRE_ALERT_RECORD_TYPE_LAB_RESULT': 'Resultado de laboratório',

    /**
     * WhatsApp messages
     */
    'LNG_LAYOUT_MENU_ITEM_WHATSAPP_MESSAGES_LABEL': 'Mensagens de WhatsApp',
    'LNG_PAGE_LIST_WHATSAPP_MESSAGES_TITLE': 'Mensagens de WhatsApp',
    'LNG_PAGE_LIST_WHATSAPP_MESSAGES_ACTION_MODIFY': 'Modificar mensagem',
    'LNG_PAGE_LIST_WHATSAPP_MESSAGES_ACTION_ENABLE_DISABLE': 'Ativar / desativar',
    'LNG_PAGE_LIST_WHATSAPP_MESSAGES_ACTION_DELETE': 'Excluir mensagem',
    'LNG_PAGE_LIST_WHATSAPP_MESSAGES_ACTION_DELETE_SUCCESS_MESSAGE': 'Mensagem excluída com sucesso',
    'LNG_PAGE_LIST_WHATSAPP_MESSAGES_ACTION_TOGGLE_ENABLED_SUCCESS_MESSAGE': 'Mensagem atualizada com sucesso',
    'LNG_DIALOG_CONFIRM_DELETE_WHATSAPP_MESSAGE': 'Tem certeza que deseja excluir a mensagem "{{name}}"?',
    'LNG_PAGE_CREATE_WHATSAPP_MESSAGE_TITLE': 'Criar mensagem de WhatsApp',
    'LNG_PAGE_MODIFY_WHATSAPP_MESSAGE_TITLE': 'Modificar mensagem de WhatsApp',
    'LNG_PAGE_CREATE_WHATSAPP_MESSAGE_ACTION_CREATE_SUCCESS_MESSAGE': 'Mensagem criada com sucesso',
    'LNG_PAGE_MODIFY_WHATSAPP_MESSAGE_ACTION_MODIFY_SUCCESS_MESSAGE': 'Mensagem modificada com sucesso',
    'LNG_WHATSAPP_MESSAGE_FIELD_LABEL_OUTBREAK': 'Surto',
    'LNG_WHATSAPP_MESSAGE_FIELD_LABEL_TITLE': 'Título',
    'LNG_WHATSAPP_MESSAGE_FIELD_LABEL_MESSAGE': 'Mensagem',
    'LNG_WHATSAPP_MESSAGE_FIELD_LABEL_MESSAGE_DESCRIPTION': 'A mensagem pode incluir os dados do registro: <b>{nome}</b> primeiro nome, <b>{sobrenome}</b> sobrenome, <b>{nome_completo}</b> nome completo, <b>{id}</b> ID do caso / contato e <b>{surto}</b> nome do surto',
    'LNG_WHATSAPP_MESSAGE_FIELD_LABEL_APPLIES_TO': 'Disponível para',
    'LNG_WHATSAPP_MESSAGE_FIELD_LABEL_ACTIVE': 'Ativa',
    'LNG_WHATSAPP_MESSAGE_FIELD_LABEL_CREATED_AT': 'Criada em',
    'LNG_WHATSAPP_MESSAGE_FIELD_LABEL_CREATED_BY': 'Criada por',
    'LNG_WHATSAPP_MESSAGE_FIELD_LABEL_UPDATED_AT': 'Atualizada em',
    'LNG_WHATSAPP_MESSAGE_FIELD_LABEL_UPDATED_BY': 'Atualizada por',
    'LNG_WHATSAPP_MESSAGE_FIELD_LABEL_DELETED': 'Excluída',
    'LNG_WHATSAPP_MESSAGE_FIELD_LABEL_DELETED_AT': 'Excluída em',
    'LNG_WHATSAPP_MESSAGE_APPLIES_TO_ALL': 'Casos e contatos',
    'LNG_WHATSAPP_MESSAGE_APPLIES_TO_CASE': 'Casos',
    'LNG_WHATSAPP_MESSAGE_APPLIES_TO_CONTACT': 'Contatos',
    'LNG_PAGE_LIST_CASES_ACTION_SEND_WHATSAPP_MESSAGE': 'Enviar mensagem pelo WhatsApp',
    'LNG_PAGE_LIST_CONTACTS_ACTION_SEND_WHATSAPP_MESSAGE': 'Enviar mensagem pelo WhatsApp',
    'LNG_WHATSAPP_CHAT_TITLE': 'Mensagem de WhatsApp',
    'LNG_WHATSAPP_CHAT_LABEL_PHONE': 'Telefone',
    'LNG_WHATSAPP_CHAT_LABEL_PHONE_PLACEHOLDER': 'DDI + DDD + número',
    'LNG_WHATSAPP_CHAT_LABEL_TEMPLATE': 'Mensagem',
    'LNG_WHATSAPP_CHAT_LABEL_MESSAGE_PLACEHOLDER': 'Digite uma mensagem',
    'LNG_WHATSAPP_CHAT_BUTTON_SEND': 'Abrir no WhatsApp',
    'LNG_WHATSAPP_CHAT_BUTTON_MINIMIZE': 'Minimizar',
    'LNG_WHATSAPP_CHAT_BUTTON_RESTORE': 'Restaurar',
    'LNG_WHATSAPP_CHAT_NO_PHONE': 'Este registro não tem telefone salvo. Digite o número para enviar a mensagem.',
    'LNG_WHATSAPP_CHAT_INVALID_PHONE': 'O telefone salvo não é válido para o WhatsApp. Confira o número.',
    'LNG_WHATSAPP_CHAT_NO_MESSAGE': 'Nenhuma mensagem de WhatsApp ativa configurada para este surto. Digite a mensagem a enviar.',
    'LNG_WHATSAPP_CHAT_HINT': 'A conversa abre no WhatsApp Web, numa janela pequena ao lado da tela, na conta conectada neste navegador, com a mensagem pronta para enviar.',
    'LNG_WHATSAPP_CHAT_POPUP_BLOCKED': 'O navegador bloqueou a janela do WhatsApp Web. Permita pop-ups para o Go.Data e tente novamente.',
    'LNG_ROLE_AVAILABLE_PERMISSIONS_GROUP_WHATSAPP_MESSAGE': 'Mensagens de WhatsApp',
    'LNG_ROLE_AVAILABLE_PERMISSIONS_GROUP_WHATSAPP_MESSAGE_DESCRIPTION': 'Configurar as mensagens de WhatsApp dos surtos e enviá-las para casos e contatos',
    'LNG_ROLE_AVAILABLE_PERMISSIONS_LIST_WHATSAPP_MESSAGE': 'Listar mensagens de WhatsApp',
    'LNG_ROLE_AVAILABLE_PERMISSIONS_LIST_WHATSAPP_MESSAGE_DESCRIPTION': 'Permite listar as mensagens de WhatsApp configuradas para os surtos',
    'LNG_ROLE_AVAILABLE_PERMISSIONS_VIEW_WHATSAPP_MESSAGE': 'Ver mensagem de WhatsApp',
    'LNG_ROLE_AVAILABLE_PERMISSIONS_VIEW_WHATSAPP_MESSAGE_DESCRIPTION': 'Permite ver uma mensagem de WhatsApp',
    'LNG_ROLE_AVAILABLE_PERMISSIONS_CREATE_WHATSAPP_MESSAGE': 'Criar mensagem de WhatsApp',
    'LNG_ROLE_AVAILABLE_PERMISSIONS_CREATE_WHATSAPP_MESSAGE_DESCRIPTION': 'Permite criar mensagens de WhatsApp para os surtos',
    'LNG_ROLE_AVAILABLE_PERMISSIONS_MODIFY_WHATSAPP_MESSAGE': 'Modificar mensagem de WhatsApp',
    'LNG_ROLE_AVAILABLE_PERMISSIONS_MODIFY_WHATSAPP_MESSAGE_DESCRIPTION': 'Permite modificar, ativar e desativar mensagens de WhatsApp',
    'LNG_ROLE_AVAILABLE_PERMISSIONS_DELETE_WHATSAPP_MESSAGE': 'Excluir mensagem de WhatsApp',
    'LNG_ROLE_AVAILABLE_PERMISSIONS_DELETE_WHATSAPP_MESSAGE_DESCRIPTION': 'Permite excluir mensagens de WhatsApp',
    'LNG_ROLE_AVAILABLE_PERMISSIONS_SEND_WHATSAPP_MESSAGE': 'Enviar mensagem de WhatsApp',
    'LNG_ROLE_AVAILABLE_PERMISSIONS_SEND_WHATSAPP_MESSAGE_DESCRIPTION': 'Permite abrir o chat de WhatsApp nas listas de casos e contatos, com a mensagem configurada para o surto',

    /**
     * User
     */
    'LNG_USER_FIELD_LABEL_VIEW_MULTIPLE_LOCATIONS': 'Ver vários locais',
    'LNG_USER_FIELD_LABEL_VIEW_MULTIPLE_LOCATIONS_DESCRIPTION': 'Permite que o usuário veja vários locais ao mesmo tempo',

    /**
     * Team notifications
     */
    'LNG_COMMON_BUTTON_MARK_ALL_AS_READ': 'Marcar tudo como lido',
    'LNG_COMMON_BUTTON_MARK_AS_READ': 'Marcar como lida',
    'LNG_COMMON_BUTTON_REMOVE_NOTIFICATION': 'Remover notificação',

    /**
     * Questionnaire answer limits
     */
    'LNG_QUESTIONNAIRE_TEMPLATE_QUESTION_FIELD_LABEL_ANSWER_LIMITS': 'Limites da resposta',
    'LNG_QUESTIONNAIRE_TEMPLATE_QUESTION_FIELD_LABEL_MIN_VALUE': 'Valor mínimo',
    'LNG_QUESTIONNAIRE_TEMPLATE_QUESTION_FIELD_LABEL_MAX_VALUE': 'Valor máximo',
    'LNG_QUESTIONNAIRE_TEMPLATE_QUESTION_FIELD_LABEL_MIN_LENGTH': 'Mínimo de caracteres',
    'LNG_QUESTIONNAIRE_TEMPLATE_QUESTION_FIELD_LABEL_MAX_LENGTH': 'Máximo de caracteres',
    'LNG_QUESTIONNAIRE_TEMPLATE_QUESTION_FIELD_LABEL_MIN_DATE': 'Data mínima',
    'LNG_QUESTIONNAIRE_TEMPLATE_QUESTION_FIELD_LABEL_MAX_DATE': 'Data máxima',
    'LNG_QUESTIONNAIRE_TEMPLATE_QUESTION_FIELD_LABEL_DISALLOW_FUTURE_DATES': 'Não permitir datas futuras',
    'LNG_QUESTIONNAIRE_TEMPLATE_QUESTION_FIELD_LABEL_MIN_SELECTIONS': 'Mínimo de opções marcadas',
    'LNG_QUESTIONNAIRE_TEMPLATE_QUESTION_FIELD_LABEL_MAX_SELECTIONS': 'Máximo de opções marcadas',

    /**
     * Questionnaire alert rule
     */
    'LNG_QUESTIONNAIRE_TEMPLATE_QUESTION_FIELD_LABEL_ALERT_RULE': 'Regra de alerta',
    'LNG_QUESTIONNAIRE_TEMPLATE_QUESTION_FIELD_LABEL_ALERT_RULE_ENABLED': 'Ativar regra de alerta',
    'LNG_QUESTIONNAIRE_TEMPLATE_QUESTION_FIELD_LABEL_ALERT_RULE_ENABLED_DESCRIPTION': 'Exibe um alerta quando todas as respostas obrigatórias forem marcadas e a quantidade de respostas que contam atingir o mínimo',
    'LNG_QUESTIONNAIRE_TEMPLATE_QUESTION_FIELD_LABEL_ALERT_RULE_MIN_ANSWERS': 'Quantidade mínima de respostas',
    'LNG_QUESTIONNAIRE_TEMPLATE_QUESTION_FIELD_LABEL_ALERT_RULE_MESSAGE': 'Mensagem do alerta',
    'LNG_QUESTIONNAIRE_TEMPLATE_QUESTION_ANSWER_FIELD_LABEL_ALERT_RULE_COUNTS': 'Conta para o alerta',
    'LNG_QUESTIONNAIRE_TEMPLATE_QUESTION_ANSWER_FIELD_LABEL_ALERT_RULE_COUNTS_DESCRIPTION': 'Esta resposta conta para a quantidade mínima da regra de alerta da pergunta',
    'LNG_QUESTIONNAIRE_TEMPLATE_QUESTION_ANSWER_FIELD_LABEL_ALERT_RULE_REQUIRED': 'Obrigatória para o alerta',
    'LNG_QUESTIONNAIRE_TEMPLATE_QUESTION_ANSWER_FIELD_LABEL_ALERT_RULE_REQUIRED_DESCRIPTION': 'O alerta só é exibido se esta resposta estiver marcada (ela também conta para o mínimo)',
    'LNG_QUESTIONNAIRE_ALERT_RULE_DEFAULT_MESSAGE': 'Atenção: as respostas marcadas indicam grandes chances de confirmação',

    /**
     * Team notifications
     */
    'LNG_LAYOUT_MENU_ITEM_TEAM_NOTIFICATIONS_LABEL': 'Notificações da equipe',
    'LNG_LAYOUT_MENU_ITEM_TEAM_NOTIFICATIONS_NO_DATA_LABEL': 'Nenhuma notificação',
    'LNG_LAYOUT_MENU_ITEM_NOTIFICATION_SETTINGS_LABEL': 'Configurações de notificações',
    'LNG_DIALOG_CONFIRM_DELETE_TEAM_NOTIFICATION': 'Tem certeza de que deseja excluir a notificação "{{name}}"?',

    'LNG_TEAM_NOTIFICATION_FIELD_LABEL_TEAM': 'Equipe',
    'LNG_TEAM_NOTIFICATION_FIELD_LABEL_TITLE': 'Título',
    'LNG_TEAM_NOTIFICATION_FIELD_LABEL_MESSAGE': 'Mensagem',
    'LNG_TEAM_NOTIFICATION_FIELD_LABEL_SEVERITY': 'Severidade',
    'LNG_TEAM_NOTIFICATION_FIELD_LABEL_RECURRING': 'Recorrente',
    'LNG_TEAM_NOTIFICATION_FIELD_LABEL_RECURRENCE_INTERVAL': 'Intervalo de recorrência',
    'LNG_TEAM_NOTIFICATION_FIELD_LABEL_RECURRENCE_UNIT': 'Unidade de recorrência',
    'LNG_TEAM_NOTIFICATION_FIELD_LABEL_ACTIVE': 'Ativa',
    'LNG_TEAM_NOTIFICATION_FIELD_LABEL_CREATED_AT': 'Criada em',
    'LNG_TEAM_NOTIFICATION_FIELD_LABEL_OUTBREAK': 'Surto',
    'LNG_TEAM_NOTIFICATION_FIELD_LABEL_TARGET_TYPE': 'Enviar para',
    'LNG_TEAM_NOTIFICATION_FIELD_LABEL_TEAMS': 'Equipes',
    'LNG_TEAM_NOTIFICATION_FIELD_LABEL_LOCATIONS': 'Localizações',
    'LNG_TEAM_NOTIFICATION_FIELD_LABEL_LOCATIONS_DESCRIPTION': 'Todas as equipes que atuam nas localizações selecionadas ou em qualquer sub-localização delas recebem a notificação',
    'LNG_TEAM_NOTIFICATION_FIELD_LABEL_RECIPIENTS': 'Destinatários',
    'LNG_TEAM_NOTIFICATION_TARGET_TYPE_TEAM': 'Equipes',
    'LNG_TEAM_NOTIFICATION_TARGET_TYPE_LOCATION': 'Localizações',

    'LNG_TEAM_NOTIFICATION_SEVERITY_GREEN': 'Verde',
    'LNG_TEAM_NOTIFICATION_SEVERITY_YELLOW': 'Amarelo',
    'LNG_TEAM_NOTIFICATION_SEVERITY_RED': 'Vermelho',
    'LNG_TEAM_NOTIFICATION_RECURRENCE_UNIT_HOURS': 'Horas',
    'LNG_TEAM_NOTIFICATION_RECURRENCE_UNIT_DAYS': 'Dias',
    'LNG_TEAM_NOTIFICATION_RECURRENCE_UNIT_WEEKS': 'Semanas',
    'LNG_TEAM_NOTIFICATION_RECURRENCE_UNIT_MONTHS': 'Meses',
    'LNG_TEAM_NOTIFICATION_RECURRENCE_UNIT_YEARS': 'Anos',

    'LNG_PAGE_LIST_TEAM_NOTIFICATIONS_TITLE': 'Notificações da equipe',
    'LNG_PAGE_LIST_TEAM_NOTIFICATIONS_ACTION_MODIFY': 'Modificar notificação',
    'LNG_PAGE_LIST_TEAM_NOTIFICATIONS_ACTION_ENABLE_DISABLE': 'Ativar / Desativar',
    'LNG_PAGE_LIST_TEAM_NOTIFICATIONS_ACTION_TOGGLE_ENABLED_SUCCESS_MESSAGE': 'Notificação atualizada com sucesso',
    'LNG_PAGE_LIST_TEAM_NOTIFICATIONS_ACTION_DELETE': 'Excluir notificação',
    'LNG_PAGE_LIST_TEAM_NOTIFICATIONS_ACTION_DELETE_SUCCESS_MESSAGE': 'Notificação excluída com sucesso',

    'LNG_PAGE_CREATE_TEAM_NOTIFICATION_TITLE': 'Criar notificação da equipe',
    'LNG_PAGE_CREATE_TEAM_NOTIFICATION_ACTION_CREATE_TEAM_NOTIFICATION_SUCCESS_MESSAGE': 'Notificação criada com sucesso',
    'LNG_PAGE_MODIFY_TEAM_NOTIFICATION_TITLE': 'Modificar notificação da equipe',
    'LNG_PAGE_MODIFY_TEAM_NOTIFICATION_ACTION_MODIFY_TEAM_NOTIFICATION_SUCCESS_MESSAGE': 'Notificação modificada com sucesso',

    'LNG_PAGE_NOTIFICATION_SETTINGS_TITLE': 'Configurações de notificações',
    'LNG_PAGE_NOTIFICATION_SETTINGS_DESCRIPTION': 'Configure quantas notificações aparecem no histórico e com que frequência o sistema verifica as notificações recorrentes.',
    'LNG_PAGE_NOTIFICATION_SETTINGS_ACTION_CONFIGURE_BUTTON': 'Configurar',
    'LNG_PAGE_NOTIFICATION_SETTINGS_DIALOG_TITLE': 'Configurar notificações',
    'LNG_PAGE_NOTIFICATION_SETTINGS_DIALOG_EXISTING_CONFIGURATION_INFO': 'Configuração atual',
    'LNG_PAGE_NOTIFICATION_SETTINGS_DIALOG_SUCCESS_MESSAGE': 'Configurações salvas com sucesso',

    'LNG_NOTIFICATION_SETTINGS_FIELD_LABEL_HISTORY_COUNT': 'Número de notificações no histórico',
    'LNG_NOTIFICATION_SETTINGS_FIELD_LABEL_HISTORY_COUNT_DESCRIPTION': 'Número máximo de notificações exibidas no histórico de cada usuário',
    'LNG_NOTIFICATION_SETTINGS_FIELD_LABEL_CHECK_INTERVAL': 'Intervalo de verificação',
    'LNG_NOTIFICATION_SETTINGS_FIELD_LABEL_CHECK_INTERVAL_DESCRIPTION': 'Frequência com que o sistema verifica se há notificações recorrentes a enviar',
    'LNG_NOTIFICATION_SETTINGS_FIELD_LABEL_CHECK_INTERVAL_UNIT': 'Unidade do intervalo de verificação',
    'LNG_NOTIFICATION_SETTINGS_CHECK_INTERVAL_UNIT_MINUTES': 'Minutos',
    'LNG_NOTIFICATION_SETTINGS_CHECK_INTERVAL_UNIT_HOURS': 'Horas',
    'LNG_NOTIFICATION_SETTINGS_CHECK_INTERVAL_UNIT_DAYS': 'Dias',

    'LNG_PAGE_CREATE_OUTBREAK_LABEL_NOTIFY_TEAM': 'Notificar equipe',
    'LNG_PAGE_CREATE_OUTBREAK_LABEL_NOTIFY_TEAM_DESCRIPTION': 'Envia uma notificação para a equipe selecionada assim que o surto for criado',
    'LNG_PAGE_CREATE_OUTBREAK_LABEL_NOTIFY_TEAM_ID': 'Equipe a notificar',
    'LNG_PAGE_CREATE_OUTBREAK_LABEL_NOTIFY_TEAM_ID_DESCRIPTION': 'Equipe que vai receber a notificação',
    'LNG_PAGE_CREATE_OUTBREAK_NOTIFY_TEAM_DEFAULT_TITLE': 'Novo surto registrado',

    'LNG_PAGE_CREATE_CASE_TAB_NOTIFY_TEAM': 'Notificar equipe',
    'LNG_PAGE_CREATE_CASE_LABEL_NOTIFY_TEAM': 'Notificar equipe',
    'LNG_PAGE_CREATE_CASE_LABEL_NOTIFY_TEAM_DESCRIPTION': 'Envia uma notificação para a equipe selecionada assim que o caso for criado',
    'LNG_PAGE_CREATE_CASE_LABEL_NOTIFY_TEAM_ID': 'Equipe a notificar',
    'LNG_PAGE_CREATE_CASE_LABEL_NOTIFY_TEAM_ID_DESCRIPTION': 'Equipe que vai receber a notificação',
    'LNG_PAGE_CREATE_CASE_NOTIFY_TEAM_DEFAULT_TITLE': 'Novo caso registrado',

    'LNG_PAGE_CREATE_CONTACT_TAB_NOTIFY_TEAM': 'Notificar equipe',
    'LNG_PAGE_CREATE_CONTACT_LABEL_NOTIFY_TEAM': 'Notificar equipe',
    'LNG_PAGE_CREATE_CONTACT_LABEL_NOTIFY_TEAM_DESCRIPTION': 'Envia uma notificação para a equipe selecionada assim que o contato for criado',
    'LNG_PAGE_CREATE_CONTACT_LABEL_NOTIFY_TEAM_ID': 'Equipe a notificar',
    'LNG_PAGE_CREATE_CONTACT_LABEL_NOTIFY_TEAM_ID_DESCRIPTION': 'Equipe que vai receber a notificação',
    'LNG_PAGE_CREATE_CONTACT_NOTIFY_TEAM_DEFAULT_TITLE': 'Novo contato registrado'
  }
};
