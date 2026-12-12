/**
 * Тексты «Условия использования» и «Политика конфиденциальности».
 * Это рабочий черновик, а не юридическая консультация: перед публичным запуском
 * его стоит показать юристу и вписать данные владельца сервиса.
 */
export const LEGAL_UPDATED = '2026-12-12';

type Section = { h: string; p: string };
type Doc = { terms: Section[]; privacy: Section[] };

const ru: Doc = {
  terms: [
    {
      h: 'Что такое SolWish',
      p: 'SolWish — сервис для создания вишлистов. Владелец вишлиста делится ссылкой, а друзья бронируют подарки или переводят деньги напрямую владельцу и оставляют открытки.',
    },
    {
      h: 'Мы не принимаем и не храним деньги',
      p: 'SolWish не является платёжным сервисом. Переводы делаются вне SolWish — в банковском приложении дарителя на реквизиты, которые указал владелец вишлиста. Отметка «Я перевёл(а)» — это сообщение дарителя, а не подтверждение платежа. Мы не проверяем переводы и не отвечаем за них; вопросы по переводу решаются между дарителем, получателем и их банками.',
    },
    {
      h: 'Реквизиты и ответственность владельца',
      p: 'Владелец сам указывает реквизиты и отвечает за их правильность. Реквизиты видны всем, у кого есть ссылка на вишлист, — делитесь ей только со знакомыми. Указывать чужие реквизиты и собирать деньги обманом запрещено.',
    },
    {
      h: 'Открытки и брони',
      p: 'Открытки показываются на странице вишлиста после подтверждения получателем. Имя в брони «Я дарю это» видно всем, у кого есть ссылка. Не указывайте в открытках телефоны, адреса и другие личные данные.',
    },
    {
      h: 'Правила контента',
      p: 'Запрещены оскорбления, угрозы, мошенничество и ссылки на сторонние сайты в открытках. Мы скрываем такие тексты и можем удалить вишлист, нарушающий правила.',
    },
    {
      h: 'Аккаунт',
      p: 'Для создания вишлиста нужен вход по электронной почте. Вы отвечаете за доступ к своей почте. Дарителям аккаунт не нужен.',
    },
    {
      h: 'Изменения',
      p: 'Сервис предоставляется «как есть»: возможны ошибки и перерывы в работе. Мы постоянно его улучшаем и можем менять функции и эти условия.',
    },
  ],
  privacy: [
    {
      h: 'Что мы храним',
      p: 'Аккаунт: адрес электронной почты. Вишлист: название, описание, имя получателя, дату события, обложку, список желаний и реквизиты для перевода. Подарки: сумму, имя и текст открытки дарителя. Брони: имя. Если подключён Telegram — идентификатор чата. Заявки для бизнеса — имя, контакт и текст заявки.',
    },
    {
      h: 'Кто что видит',
      p: 'Страницу вишлиста, реквизиты, брони и подтверждённые открытки видят все, у кого есть ссылка. Если даритель скрыл имя, его видит только владелец вишлиста — чтобы сверить перевод. Почту владельца не видит никто.',
    },
    {
      h: 'Чего мы не собираем',
      p: 'Мы не получаем данные о платежах и банковских счетах дарителей и не храним пароли: вход — по одноразовому коду из письма.',
    },
    {
      h: 'Cookies и браузер',
      p: 'Cookie запоминает язык интерфейса. В браузере хранится сессия входа и токены ваших броней, чтобы вы могли их отменить.',
    },
    {
      h: 'Сторонние сервисы',
      p: 'Хостинг — Vercel, база данных и вход по почте — Supabase, уведомления — Telegram (если вы их включили). Если вы пользуетесь AI-помощником открытки, текст запроса отправляется AI-провайдеру для генерации вариантов.',
    },
    {
      h: 'Как удалить данные',
      p: 'Вишлист со всеми открытками можно удалить в разделе «Управление», Telegram-уведомления — отключить в «Моих вишлистах». Чтобы удалить аккаунт, напишите нам.',
    },
  ],
};

const en: Doc = {
  terms: [
    {
      h: 'What SolWish is',
      p: 'SolWish lets you create wishlists. The owner shares a link, and friends reserve gifts or transfer money directly to the owner and leave greeting cards.',
    },
    {
      h: 'We do not receive or hold money',
      p: 'SolWish is not a payment service. Transfers happen outside SolWish — in the giver’s banking app, to the details the wishlist owner provided. “I’ve sent it” is a message from the giver, not a payment confirmation. We do not verify or handle transfers; any questions about a transfer are between the giver, the recipient and their banks.',
    },
    {
      h: 'Payment details and the owner’s responsibility',
      p: 'The owner enters the payment details and is responsible for them. The details are visible to anyone with the wishlist link — share it only with people you know. Using someone else’s details or collecting money by deception is prohibited.',
    },
    {
      h: 'Cards and reservations',
      p: 'Cards appear on the wishlist page after the recipient confirms the gift. The name in an “I’m gifting this” reservation is visible to anyone with the link. Do not put phone numbers, addresses or other personal data in a card.',
    },
    {
      h: 'Content rules',
      p: 'Insults, threats, scams and links to other websites are not allowed in cards. We hide such texts and may delete a wishlist that breaks the rules.',
    },
    {
      h: 'Account',
      p: 'Creating a wishlist requires signing in with email. You are responsible for access to your mailbox. Givers do not need an account.',
    },
    {
      h: 'Changes',
      p: 'The service is provided “as is”: bugs and interruptions are possible. We keep improving it and may change features and these terms.',
    },
  ],
  privacy: [
    {
      h: 'What we store',
      p: 'Account: email address. Wishlist: title, description, recipient name, event date, cover, wishes and payment details. Gifts: amount, the giver’s name and card text. Reservations: a name. If you connect Telegram — the chat id. Business requests — name, contact and request text.',
    },
    {
      h: 'Who sees what',
      p: 'The wishlist page, payment details, reservations and confirmed cards are visible to anyone with the link. If a giver hides their name, only the wishlist owner sees it — to match the transfer. Nobody sees the owner’s email.',
    },
    {
      h: 'What we do not collect',
      p: 'We do not receive payment or bank account data of givers and never store passwords: you sign in with a one-time code from an email.',
    },
    {
      h: 'Cookies and your browser',
      p: 'A cookie stores the interface language. Your browser keeps your sign-in session and the tokens of your reservations so you can cancel them.',
    },
    {
      h: 'Third-party services',
      p: 'Hosting — Vercel, database and email sign-in — Supabase, notifications — Telegram (if you turn them on). If you use the AI greeting helper, your request text is sent to an AI provider to generate suggestions.',
    },
    {
      h: 'Deleting your data',
      p: 'Delete a wishlist with all its cards in “Manage” and turn off Telegram notifications in “My wishlists”. To delete your account, contact us.',
    },
  ],
};

/** Казахский текст пока не переведён юристом — показываем русскую версию. */
export const LEGAL: Record<'ru' | 'kk' | 'en', Doc> = { ru, kk: ru, en };
