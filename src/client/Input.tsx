import React, { useState, FormEvent } from "react";

interface Props {
  disabled: boolean;
  onSend: (content: string) => void;
}

export default function Input({ disabled, onSend }: Props) {
  const [value, setValue] = useState("");

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!value.trim() || disabled) return;
    onSend(value.trim());
    setValue("");
  };

  return (
    <div className="chat-input">
      <form onSubmit={handleSubmit}>
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Type a message..."
          disabled={disabled}
        />
        <button type="submit" disabled={disabled || !value.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}