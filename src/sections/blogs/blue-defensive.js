export default {
    id: 'blue',
    title: 'Blue',
    category: 'TryHackMe',
    difficulty: 'Easy',
    tags: ['Windows', 'SMB', 'Patch Management'],
    date: '2026-01-29T12:00:00',
    excerpt: 'A defensive look at Blue, from an old Windows file share to verifying the fix for MS17-010.',
    content: `
This is a write up of the <a href="https://tryhackme.com/room/blue">Blue</a> room on TryHackMe from the defender's point of view.

⸻⸻⸻⸻⸻

### What does SMB have to do with Blue?

Let's say you are working on a group project. Instead of sending a new copy of your project to everyone whenever you make a change, you put it in a shared folder. When you open a file from that folder on another Windows machine, **Server Message Block (SMB)** is one of the protocols that can handle that request.

Now, if the folder works fine for everyone, how would you know that the machine hosting it needs to be updated?

This is where I would separate two questions. Which versions of SMB does the machine still support? Which Windows security updates has it received? Opening the folder successfully doesn't answer either question.

⸻⸻⸻⸻⸻

### What is MS17-010?

**MS17-010** is the Microsoft security bulletin that covers several vulnerabilities in the Windows SMB server. One of them, **CVE-2017-0144**, is associated with EternalBlue. The update corrected how the server handled certain requests using SMBv1.

One thing that's easy to miss here is that a computer can support more than one version of SMB. If my laptop uses SMBv3 to access the share, that tells me which version we used for that connection. The server could still have SMBv1 enabled for another device.

**Answer the questions below**⸻⸻⸻⸻⸻

Which version of SMB is involved in this bulletin?
**Answer:** SMBv1

If I can open the folder using SMBv3, does that mean SMBv1 has been disabled?
**Answer:** No
**Reason:** The version used for one connection doesn't tell us every version the server accepts.

⸻⸻⸻⸻⸻

### How would I verify the fix?

For the shared folder example, I would check the following with the person managing the server.

1. Check the Windows version and update history against Microsoft's guidance. A newer cumulative update may already include the fix.
2. Check whether any devices still depend on SMBv1. For example, an older scanner might save documents directly to the shared folder.
3. Update or replace the devices that still require SMBv1, then disable the legacy protocol on the client and server.
4. Verify the configuration after the change. Have someone who normally uses the share open a file and have the scanner save a new document.

I included the last step because I could open the folder from my laptop and still miss the fact that nobody can scan a document to it anymore.

For more information, please visit Microsoft's <a href="https://learn.microsoft.com/en-us/security-updates/securitybulletins/2017/ms17-010">MS17-010 bulletin</a> and <a href="https://learn.microsoft.com/en-us/windows-server/storage/file-server/troubleshoot/detect-enable-and-disable-smbv1-v2-v3">SMB version guide</a>.
`
}
