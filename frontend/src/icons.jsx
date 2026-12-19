import {
  Activity, ArrowLeft, ArrowLeftRight, ArrowRight, AtSign, Bell, BellOff, Bike,
  BookOpen, Boxes, CalendarCheck, CalendarDays, CalendarPlus, Camera,
  ChartNoAxesColumn, Check, ChevronDown, ChevronLeft, ChevronRight, Circle,
  CircleAlert, CircleCheck, CircleHelp, CircleMinus, ClipboardCheck, Clock,
  CloudUpload, Contrast, Eye, EyeOff, FileText, Gauge, Gift, GripVertical,
  HandCoins, History, House, IdCard, Image, Inbox, KeyRound, Layers, ListChecks,
  LoaderCircle, LockKeyhole, LogIn, LogOut, MapPin, MapPinned, MessageCircle,
  Moon, Pencil, QrCode, Receipt, Search, Shield, SlidersHorizontal, Smile,
  Smartphone, Store, Sun, Ticket, TriangleAlert, Truck, Upload, User, UserPlus,
  UserRoundPen, Users, Wallet, X,
} from 'lucide-react';

const iconByClass = {
  'arrow-left': ArrowLeft, 'arrow-right': ArrowRight, 'arrow-right-from-bracket': LogOut,
  'arrow-rotate-left': Activity, 'arrow-up-from-bracket': Upload, at: AtSign,
  bell: Bell, 'bell-slash': BellOff, 'book-open': BookOpen, 'boxes-stacked': Boxes,
  calendar: CalendarDays, 'calendar-check': CalendarCheck, 'calendar-days': CalendarDays,
  'calendar-plus': CalendarPlus, camera: Camera, 'camera-retro': Camera,
  'chart-line': ChartNoAxesColumn, check: Check, 'chevron-down': ChevronDown,
  'chevron-left': ChevronLeft, 'chevron-right': ChevronRight, 'circle-check': CircleCheck,
  'circle-exclamation': CircleAlert, 'circle-half-stroke': Contrast,
  'circle-info': CircleHelp, 'circle-minus': CircleMinus, 'circle-question': CircleHelp,
  'clipboard-check': ClipboardCheck, clock: Clock, 'clock-rotate-left': History,
  'cloud-arrow-up': CloudUpload, eye: Eye, 'eye-slash': EyeOff, 'face-smile-beam': Smile,
  'file-pdf': FileText, 'gauge-high': Gauge, gift: Gift, 'grip-vertical': GripVertical,
  'hand-holding-dollar': HandCoins, house: House, 'id-card': IdCard, 'id-card-clip': IdCard,
  image: Image, inbox: Inbox, key: KeyRound, 'layer-group': Layers, 'list-check': ListChecks,
  'location-dot': MapPin, lock: LockKeyhole, 'magnifying-glass': Search,
  'map-location-dot': MapPinned, 'mobile-screen': Smartphone, 'mobile-screen-button': Smartphone,
  'money-bill-transfer': ArrowLeftRight, moon: Moon, motorcycle: Bike, pen: Pencil,
  qrcode: QrCode, receipt: Receipt, 'right-to-bracket': LogIn, 'shield-halved': Shield,
  sliders: SlidersHorizontal, store: Store, sun: Sun, ticket: Ticket,
  'triangle-exclamation': TriangleAlert, 'truck-fast': Truck, user: User,
  'user-pen': UserRoundPen, 'user-plus': UserPlus, users: Users, 'user-shield': Shield,
  wallet: Wallet, xmark: X, spinner: LoaderCircle, whatsapp: MessageCircle,
};

export function Icon({ className = '', ...props }) {
  const tokens = className.split(/\s+/).filter(Boolean);
  const iconKey = tokens.find((token) => token.startsWith('fa-') && ![
    'fa-solid', 'fa-regular', 'fa-brands', 'fa-spin',
  ].includes(token))?.slice(3);
  const Component = iconByClass[iconKey] || Circle;
  const classes = tokens.filter((token) => ![
    'fa-solid', 'fa-regular', 'fa-brands', 'fa-spin', `fa-${iconKey}`,
  ].includes(token));
  if (tokens.includes('fa-spin')) classes.push('ui-icon-spin');
  return <i className={classes.join(' ')} aria-hidden="true" {...props}><Component className="ui-icon" size="1em" strokeWidth={2} focusable="false" /></i>;
}
