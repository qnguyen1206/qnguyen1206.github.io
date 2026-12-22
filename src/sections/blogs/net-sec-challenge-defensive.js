export default {
    id: 'net-sec-challenge',
    title: 'Net Sec Challenge',
    category: 'TryHackMe',
    difficulty: 'Medium',
    tags: ['Network Security', 'Access Control', 'Log Analysis'],
    date: '2026-03-08T12:00:00',
    excerpt: 'A defensive review of network services, who needs access to them, and what the logs can tell us.',
    content: `
This is a write up of the <a href="https://tryhackme.com/room/netsecchallenge">Net Sec Challenge</a> room on TryHackMe. For this write up, I want to look at the challenge from the perspective of the person managing the server.

⸻⸻⸻⸻⸻

### Who needs access to the server?

Let's say my team is making a game and we have a website where players can download the latest build. The developers need to publish new builds, the players need to download them, and someone has to maintain the server.

All three groups use the same server. Do they need access to the same services?

[table]
User | What they need to do | Access I would give them
Player | Download a released build | Read the published files over HTTPS
Developer | Publish a new build | Upload through the team's authenticated release process
Administrator | Maintain the server | Use a restricted management connection with an individual account
[/table]

If we used an FTP service to upload builds at the beginning of the project and later switched to an automated release process, I would check whether anything still uses FTP. The new process can work perfectly fine while the old service is still running.

⸻⸻⸻⸻⸻

### What can we learn from the logs?

Suppose we see failed sign-ins for the same account every five minutes. My first question would be, what else happens every five minutes?

If a scheduled job runs at the same time, I would compare the time, account and source recorded in the authentication logs with the job history. I would also check when the failures started and if there were any successful sign-ins during that period.

For example, if the failures started right after the account's password was changed, the job might still be using an outdated credential. We can check that explanation against the job configuration and confirm whether the next scheduled run succeeds after the configuration is corrected.

**Answer the questions below**⸻⸻⸻⸻⸻

Which service in our example should we review after changing the way we publish the game?
**Answer:** FTP
**Reason:** The team may have stopped using it, but switching the release process doesn't automatically disable the old service.

Do repeated failed sign-ins prove that someone gained access to the server?
**Answer:** No
**Reason:** They tell us which attempts failed. We still need to check the successful sign-ins and what happened during those sessions.

⸻⸻⸻⸻⸻

### Summary

I would keep a list of each service, who is responsible for it and why we need it. In the example above, the best time to review that list is when we change how we release the game. That's when we know exactly which part of the old process we just replaced.

For more information, please visit the <a href="https://www.cyber.gov.au/advisory/enhanced-visibility-and-hardening-guidance-for-communications-infrastructure">joint guidance on network visibility and hardening</a>.
`
}
