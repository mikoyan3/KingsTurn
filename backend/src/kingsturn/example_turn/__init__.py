"""The facts of the "How it works" page, made by KingsTurn's own code (#292;
``docs/thesis/how-it-works-page.md`` §16).

``generate.example_turn`` plays the page's example Turn through the Agent loop, the Tools and the
``text`` parser with a scripted Model; ``referee_facts`` judges the example Game from the Referee's
recorded lines (``referee_lines.json``) with the move quality code. It makes no model call and needs
no Stockfish. ``python -m kingsturn.example_turn <output.json>`` writes the result;
``npm run generate:facts`` in ``frontend/`` calls it. Like ``composition.py`` it sits outside the
layers, because it wires the in-process MCP Tool server to the application.
"""
