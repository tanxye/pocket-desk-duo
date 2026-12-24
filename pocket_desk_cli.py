import json
from decimal import Decimal
from pathlib import Path
from openai_client import call_gpt

INDENT = "    "
MAX_TOOL_CALLS = 5
config = json.loads(Path(__file__).with_name("docs").joinpath("pockie-agents.json").read_text())
FORMAT = config["format"]
TODO_PERSONALITY = config["1"]["personality"]
todos = []
expenses = {}
listed = False


def label(value):
    return isinstance(value, str) and 0 < len(value.strip()) <= 200 and value.isprintable()


def add_todo(parameters):
    global listed
    task = parameters.get("task")
    priority = parameters.get("priority")
    if not label(task) or priority not in ("high", "low"):
        return "Invalid task or priority."
    todos.append(dict(task=task.strip(), priority=priority))
    listed = False
    return "Added: " + task.strip()


def list_todos(parameters):
    global listed
    listed = True
    return "\n".join(f"{i}. {t['task']} ({t['priority']})"
                     for i, t in enumerate(todos, 1)) or "The list is empty."


def complete_todo(parameters):
    global listed
    number = parameters.get("number")
    if type(number) is not int or not 1 <= number <= len(todos):
        return "There is no task with that number."
    if not listed:
        return "Call list_todos first."
    listed = False
    return "Completed: " + todos.pop(number - 1)["task"]


def add_expense(parameters):
    category = parameters.get("category")
    amount = parameters.get("amount")
    if not label(category) or type(amount) not in (int, float) or not 0 < amount <= 999999999:
        return "Invalid amount or category."
    amount = Decimal(str(amount))
    if amount != round(amount, 2):
        return "Use at most two decimal places."
    category = category.strip().lower()
    expenses[category] = expenses.get(category, 0) + amount
    return f"Recorded {amount:.2f} for {category}."


def get_total(parameters):
    return f"Total: {sum(expenses.values()):.2f}\n" + "\n".join(
        f"{key}: {value:.2f}" for key, value in expenses.items())


def build_agent(key, *functions):
    spec = config[key]
    tools = {fn.__name__: dict(function=fn, description=spec["tools"][fn.__name__])
             for fn in functions}
    return {**spec, "tools": tools}


TODO_AGENT = build_agent("1", add_todo, list_todos, complete_todo)
TODO_TOOLS = TODO_AGENT["tools"]
FINANCE_AGENT = build_agent("2", add_expense, get_total)
AGENTS = {"1": TODO_AGENT, "2": FINANCE_AGENT}


def make_message(role, content):
    return dict(role=role, content=content)


def format_messages(messages):
    names = dict(system="Instructions", user="User", assistant="Assistant", tool="Tool result")
    return "".join(names[m["role"]] + ": " + m["content"] +
                   ("\n\n" if m["role"] == "system" else "\n") for m in messages) + "Assistant:"


def turn(agent, messages, text):
    global listed
    listed = False
    tools = agent["tools"]
    messages.append(make_message("user", text))
    for _ in range(MAX_TOOL_CALLS):
        prompt = format_messages(messages[1:])
        if len(prompt) > 64000:
            raise ValueError("Conversation full. Restart the program.")
        raw = call_gpt(prompt, instructions=messages[0]["content"])
        reply = json.loads(raw)
        if not isinstance(reply, dict):
            raise ValueError("Invalid reply.")
        if reply.get("type") == "response_to_human" and isinstance(reply.get("message"), str):
            messages.append(make_message("assistant", raw))
            return reply["message"]
        name, params = reply.get("tool_name"), reply.get("tool_parameters")
        if reply.get("type") != "tool_call_request" or not isinstance(name, str) or not isinstance(params, dict):
            raise ValueError("Invalid tool request.")
        messages.append(make_message("assistant", raw))
        print(INDENT + "[tool call]", repr(name), params)
        result = tools[name]["function"](params) if name in tools else "Unknown tool: " + name
        messages.append(make_message("tool", result))
    return "Too many tool calls, so I stopped."


def run_agent(agent):
    rules = "You are Pockie. " + agent["personality"] + "\n" + FORMAT + "\nTools:"
    for name, tool in agent["tools"].items():
        rules += "\n" + name + ", " + tool["description"]
    messages = [make_message("system", rules)]
    while True:
        text = input("You: ").strip()
        if text.lower() in ("quit", "exit"):
            return
        if text:
            try:
                answer = turn(agent, messages, text)
                print(INDENT + "Pockie: " + "".join(c for c in answer if c.isprintable() or c == "\n"))
            except (ValueError, RuntimeError, OSError) as error:
                print(INDENT + str(error))


def main():
    print("Which agent do you want to talk to? (exit to quit)")
    for key, agent in AGENTS.items():
        print(key + ".", agent["name"])
    while True:
        choice = input("> ").strip()
        if choice in AGENTS:
            return run_agent(AGENTS[choice])
        if choice == "exit":
            return


if __name__ == "__main__":
    try:
        main()
    except (EOFError, KeyboardInterrupt):
        print()
