# Session start

At the start of every cloud session, attach the user's local folder before other work:

1. Call `list_computer_folders`.
2. If the folder `Cursor` on computer `Air-de-Mauri.lan` is listed and online, call `request_computer_folder` for it.
3. If it is offline or not listed, tell the user in one line and continue without it.
