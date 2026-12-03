import { useContext } from "react";

import { resolveMessages } from "@weekwise/core";

import MessagesContext from "./MessagesContext";
import useDateUtils from "./useDateUtils";

/** Interface strings in the language of the date adapter's locale. */
export default function useMessages() {
  const messages = useContext(MessagesContext);
  const dateUtils = useDateUtils();
  return messages ?? resolveMessages(dateUtils.locale);
}
