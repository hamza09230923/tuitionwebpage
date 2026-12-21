# Hamza's automatic lesson recordings

The integration is restricted to Hamza's verified MySchola tutor account and his existing AQA Higher Biology, Chemistry and Physics classes. Recordings are copied to the existing private Cloudflare R2 bucket, then published using the website's usual class enrolment and video permissions. The administrator can still withdraw an imported recording. The private `.local` configuration file is excluded from Firebase function deployments and Git.

## Connect MySchola's Zoom account

1. In the [Zoom App Marketplace](https://marketplace.zoom.us/), create a Server-to-Server OAuth app for MySchola. Complete its developer contact information and add these scopes.

   - `cloud_recording:read:recording:admin` for the recording completion event.
   - `cloud_recording:read:list_recording_files:admin` for retrieving the MP4.
   - `meeting:read:meeting:admin` for the one-time verification of the three Zoom meetings.

2. Activate the OAuth app. In the Feature section, enable Event Subscriptions to obtain the webhook Secret Token. Copy the account ID, client ID, client secret and webhook Secret Token into `functions/hamza-zoom-config.local`. Keep `hostId` empty initially. Do not commit this file or send its contents in chat. Set `autoApprove` to `false` if imported recordings should wait for an administrator's approval.
3. Verify that the three Zoom meetings belong to the same host using the command below. It fills in the host ID automatically and reports each meeting's automatic recording setting.

   ```powershell
   node scripts/prepare-hamza-zoom.js
   ```

4. Save the verified configuration as a Firebase secret and deploy only these two functions.

   ```powershell
   firebase functions:secrets:set HAMZA_ZOOM_CONFIG --project myschola-5ec1f --data-file functions/hamza-zoom-config.local
   firebase deploy --project myschola-5ec1f --only functions:hamzaZoomWebhook,functions:processHamzaZoomRecording
   ```

5. In Zoom's Feature section, add an event subscription for **All Recordings have completed** (`recording.completed`). Set the Event Notification Endpoint URL to `https://us-central1-myschola-5ec1f.cloudfunctions.net/hamzaZoomWebhook`, validate it, save and activate the subscription. If Zoom requires endpoint validation before app activation, deploy with the webhook configuration first, with the host ID empty. After activation, run the preparation command and update the Firebase secret and functions with the verified host ID. An empty host ID prevents imports.
6. Enable automatic cloud recording on the three existing recurring meetings. Existing recurring meetings need their recording settings edited individually.

## Confirm a lesson import

Run a short test meeting using one of Hamza's mapped meetings. Once Zoom finishes processing, check the corresponding class recording list in MySchola. The Firestore `hamzaZoomRecordingJobs` collection tracks each Zoom occurrence, retries and completion. The user-facing recording appears after the MP4 upload completes and the class assignment is rechecked. Duplicate notifications cannot create another record for the same occurrence.

If Hamza is reassigned to a different exam board, tier or year group, the existing mapping stops accepting that class until it is updated. New Zoom meeting IDs also require an explicit mapping update.
