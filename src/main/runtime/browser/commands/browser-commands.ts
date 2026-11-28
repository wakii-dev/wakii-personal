import type { RuntimeBrowserCommandHost } from './browser-command-contracts'
import { boundCommands } from './browser-command-bindings'
import { wrapBrowserPageCommands } from './browser-command-page-wrap'
import { RuntimeBrowserCommandTargets } from './browser-command-targets'
import { RuntimeBrowserTabCatalog } from '../tabs/browser-tab-catalog'
import { RuntimeBrowserNavigation } from './browser-navigation'
import { RuntimeBrowserElementActions } from './browser-element-actions'
import { RuntimeBrowserPointerInput } from './browser-pointer-input'
import { RuntimeBrowserPageMenu } from './browser-page-menu'
import { RuntimeBrowserGrab } from './browser-grab-commands'
import { RuntimeBrowserCapture } from './browser-capture'
import { RuntimeBrowserNetwork } from '../network/browser-network'
import { RuntimeBrowserStorage } from './browser-storage'
import { RuntimeBrowserTabQueries } from '../tabs/browser-tab-queries'
import { RuntimeBrowserTabCreation } from '../tabs/browser-tab-creation'
import { RuntimeBrowserTabClose } from '../tabs/browser-tab-close'
import { RuntimeBrowserProfiles } from './browser-profiles'
import { RuntimeBrowserScreencasts } from '../screencast/browser-screencasts'
import { RuntimeBrowserDialogs } from './browser-dialogs'

export class RuntimeBrowserCommands {
  readonly browserSnapshot: RuntimeBrowserCommandTargets['browserSnapshot']
  readonly browserClick: RuntimeBrowserNavigation['browserClick']
  readonly browserGoto: RuntimeBrowserNavigation['browserGoto']
  readonly browserBack: RuntimeBrowserNavigation['browserBack']
  readonly browserReload: RuntimeBrowserNavigation['browserReload']
  readonly browserStop: RuntimeBrowserNavigation['browserStop']
  readonly browserFill: RuntimeBrowserElementActions['browserFill']
  readonly browserType: RuntimeBrowserElementActions['browserType']
  readonly browserSelect: RuntimeBrowserElementActions['browserSelect']
  readonly browserScroll: RuntimeBrowserElementActions['browserScroll']
  readonly browserHover: RuntimeBrowserElementActions['browserHover']
  readonly browserDrag: RuntimeBrowserElementActions['browserDrag']
  readonly browserUpload: RuntimeBrowserElementActions['browserUpload']
  readonly browserWait: RuntimeBrowserElementActions['browserWait']
  readonly browserCheck: RuntimeBrowserElementActions['browserCheck']
  readonly browserFocus: RuntimeBrowserElementActions['browserFocus']
  readonly browserClear: RuntimeBrowserElementActions['browserClear']
  readonly browserSelectAll: RuntimeBrowserElementActions['browserSelectAll']
  readonly browserKeypress: RuntimeBrowserElementActions['browserKeypress']
  readonly browserDblclick: RuntimeBrowserElementActions['browserDblclick']
  readonly browserScrollIntoView: RuntimeBrowserElementActions['browserScrollIntoView']
  readonly browserGet: RuntimeBrowserElementActions['browserGet']
  readonly browserIs: RuntimeBrowserElementActions['browserIs']
  readonly browserFind: RuntimeBrowserElementActions['browserFind']
  readonly browserHighlight: RuntimeBrowserElementActions['browserHighlight']
  readonly browserExec: RuntimeBrowserElementActions['browserExec']
  readonly browserKeyboardInsertText!: RuntimeBrowserPointerInput['browserKeyboardInsertText']
  readonly browserMouseMove!: RuntimeBrowserPointerInput['browserMouseMove']
  readonly browserMouseDown!: RuntimeBrowserPointerInput['browserMouseDown']
  readonly browserMouseClick!: RuntimeBrowserPointerInput['browserMouseClick']
  readonly browserMouseUp!: RuntimeBrowserPointerInput['browserMouseUp']
  readonly browserMouseWheel!: RuntimeBrowserPointerInput['browserMouseWheel']
  readonly browserScreenshot!: RuntimeBrowserCapture['browserScreenshot']
  readonly browserPdf!: RuntimeBrowserCapture['browserPdf']
  readonly browserFullScreenshot!: RuntimeBrowserCapture['browserFullScreenshot']
  readonly browserCaptureStart!: RuntimeBrowserCapture['browserCaptureStart']
  readonly browserCaptureStop!: RuntimeBrowserCapture['browserCaptureStop']
  readonly browserConsoleLog!: RuntimeBrowserCapture['browserConsoleLog']
  readonly browserEval!: RuntimeBrowserCapture['browserEval']
  readonly browserNetworkLog!: RuntimeBrowserNetwork['browserNetworkLog']
  readonly browserForward!: RuntimeBrowserNavigation['browserForward']
  readonly browserCookieGet!: RuntimeBrowserNetwork['browserCookieGet']
  readonly browserCookieSet!: RuntimeBrowserNetwork['browserCookieSet']
  readonly browserCookieDelete!: RuntimeBrowserNetwork['browserCookieDelete']
  readonly browserSetViewport!: RuntimeBrowserNetwork['browserSetViewport']
  readonly browserSetGeolocation!: RuntimeBrowserNetwork['browserSetGeolocation']
  readonly browserInterceptEnable!: RuntimeBrowserNetwork['browserInterceptEnable']
  readonly browserInterceptDisable!: RuntimeBrowserNetwork['browserInterceptDisable']
  readonly browserInterceptList!: RuntimeBrowserNetwork['browserInterceptList']
  readonly browserSetDevice!: RuntimeBrowserNetwork['browserSetDevice']
  readonly browserSetOffline!: RuntimeBrowserNetwork['browserSetOffline']
  readonly browserSetHeaders!: RuntimeBrowserNetwork['browserSetHeaders']
  readonly browserSetCredentials!: RuntimeBrowserNetwork['browserSetCredentials']
  readonly browserSetMedia!: RuntimeBrowserNetwork['browserSetMedia']
  readonly browserZoom!: RuntimeBrowserNavigation['browserZoom']
  readonly browserSiteDisplay!: RuntimeBrowserNavigation['browserSiteDisplay']
  readonly browserSetSiteColorScheme!: RuntimeBrowserNavigation['browserSetSiteColorScheme']
  readonly browserSetAudioMuted!: RuntimeBrowserNavigation['browserSetAudioMuted']
  readonly browserFindInPage!: RuntimeBrowserNavigation['browserFindInPage']
  readonly browserStopFindInPage!: RuntimeBrowserNavigation['browserStopFindInPage']
  readonly browserReplaceMisspelling!: RuntimeBrowserPageMenu['browserReplaceMisspelling']
  readonly browserAddWordToDictionary!: RuntimeBrowserPageMenu['browserAddWordToDictionary']
  readonly browserSaveImage!: RuntimeBrowserPageMenu['browserSaveImage']
  readonly browserReadImage!: RuntimeBrowserPageMenu['browserReadImage']
  readonly browserDropFiles: RuntimeBrowserPointerInput['browserDropFiles']
  readonly browserGrabSetMode!: RuntimeBrowserGrab['browserGrabSetMode']
  readonly browserGrabAwait!: RuntimeBrowserGrab['browserGrabAwait']
  readonly browserGrabCancel!: RuntimeBrowserGrab['browserGrabCancel']
  readonly browserGrabCaptureSelection!: RuntimeBrowserGrab['browserGrabCaptureSelection']
  readonly browserGrabExtractHover!: RuntimeBrowserGrab['browserGrabExtractHover']
  readonly browserGrabViewportBridge!: RuntimeBrowserGrab['browserGrabViewportBridge']
  readonly browserGrabWatch!: RuntimeBrowserGrab['browserGrabWatch']
  readonly browserDownload!: RuntimeBrowserNetwork['browserDownload']
  readonly browserClipboardRead!: RuntimeBrowserStorage['browserClipboardRead']
  readonly browserClipboardWrite!: RuntimeBrowserStorage['browserClipboardWrite']
  readonly browserStorageLocalGet!: RuntimeBrowserStorage['browserStorageLocalGet']
  readonly browserStorageLocalSet!: RuntimeBrowserStorage['browserStorageLocalSet']
  readonly browserStorageLocalClear!: RuntimeBrowserStorage['browserStorageLocalClear']
  readonly browserStorageSessionGet!: RuntimeBrowserStorage['browserStorageSessionGet']
  readonly browserStorageSessionSet!: RuntimeBrowserStorage['browserStorageSessionSet']
  readonly browserStorageSessionClear!: RuntimeBrowserStorage['browserStorageSessionClear']
  readonly browserTabList!: RuntimeBrowserTabQueries['browserTabList']
  readonly browserProceedCertificate!: RuntimeBrowserTabQueries['browserProceedCertificate']
  readonly browserTabShow!: RuntimeBrowserTabQueries['browserTabShow']
  readonly browserTabCurrent!: RuntimeBrowserTabQueries['browserTabCurrent']
  readonly browserTabAnnotations!: RuntimeBrowserTabQueries['browserTabAnnotations']
  readonly browserTabSwitch!: RuntimeBrowserTabQueries['browserTabSwitch']
  readonly browserTabCreate!: RuntimeBrowserTabCreation['browserTabCreate']
  readonly browserOpenUrlOnClient!: RuntimeBrowserTabCreation['browserOpenUrlOnClient']
  readonly browserTabClose!: RuntimeBrowserTabClose['browserTabClose']
  readonly browserTabSetProfile!: RuntimeBrowserProfiles['browserTabSetProfile']
  readonly browserTabProfileShow!: RuntimeBrowserProfiles['browserTabProfileShow']
  readonly browserTabProfileClone!: RuntimeBrowserProfiles['browserTabProfileClone']
  readonly browserProfileList!: RuntimeBrowserProfiles['browserProfileList']
  readonly browserProfileCreate!: RuntimeBrowserProfiles['browserProfileCreate']
  readonly browserProfileDelete!: RuntimeBrowserProfiles['browserProfileDelete']
  readonly browserScreencast!: RuntimeBrowserScreencasts['browserScreencast']
  readonly browserDialogAccept!: RuntimeBrowserDialogs['browserDialogAccept']
  readonly browserDialogDismiss!: RuntimeBrowserDialogs['browserDialogDismiss']

  readonly browserProfileDetectBrowsers!: RuntimeBrowserProfiles['browserProfileDetectBrowsers']
  readonly browserProfileImportFromBrowser!: RuntimeBrowserProfiles['browserProfileImportFromBrowser']
  readonly browserProfileClearGoogleCookies!: RuntimeBrowserProfiles['browserProfileClearGoogleCookies']
  readonly browserProfileClearDefaultCookies!: RuntimeBrowserProfiles['browserProfileClearDefaultCookies']
  readonly browserProfileClearCookies!: RuntimeBrowserProfiles['browserProfileClearCookies']
  readonly browserCloseServerPagesOfMissingProfiles!: RuntimeBrowserProfiles['browserCloseServerPagesOfMissingProfiles']

  constructor(host: RuntimeBrowserCommandHost) {
    const targets = new RuntimeBrowserCommandTargets(host)
    const catalog = new RuntimeBrowserTabCatalog(host, targets)
    const navigation = new RuntimeBrowserNavigation(host, targets)
    const elements = new RuntimeBrowserElementActions(targets)
    const pointer = new RuntimeBrowserPointerInput(targets)
    const capture = new RuntimeBrowserCapture(targets)
    const network = new RuntimeBrowserNetwork(targets)
    const storage = new RuntimeBrowserStorage(targets)
    const queries = new RuntimeBrowserTabQueries(host, targets, catalog)
    const creation = new RuntimeBrowserTabCreation(host, targets)
    const close = new RuntimeBrowserTabClose(queries, host, targets)
    const screencasts = new RuntimeBrowserScreencasts(host, targets, catalog)
    const profiles = new RuntimeBrowserProfiles(
      host,
      targets,
      catalog,
      creation,
      screencasts.guestSwaps,
      close
    )
    const dialogs = new RuntimeBrowserDialogs(targets)
    const pageMenu = new RuntimeBrowserPageMenu(targets)
    const grab = new RuntimeBrowserGrab(targets, catalog)
    Object.assign(
      this,
      boundCommands(profiles, [
        'browserProfileDetectBrowsers',
        'browserProfileImportFromBrowser',
        'browserProfileClearGoogleCookies',
        'browserProfileClearDefaultCookies',
        'browserProfileClearCookies',
        'browserCloseServerPagesOfMissingProfiles'
      ])
    )
    Object.assign(
      this,
      boundCommands(navigation, [
        'browserZoom',
        'browserSiteDisplay',
        'browserSetSiteColorScheme',
        'browserSetAudioMuted',
        'browserFindInPage',
        'browserStopFindInPage'
      ]),
      boundCommands(pageMenu, [
        'browserReplaceMisspelling',
        'browserAddWordToDictionary',
        'browserSaveImage',
        'browserReadImage'
      ])
    )
    this.browserDropFiles = pointer.browserDropFiles.bind(pointer)
    Object.assign(
      this,
      boundCommands(grab, [
        'browserGrabSetMode',
        'browserGrabAwait',
        'browserGrabCancel',
        'browserGrabCaptureSelection',
        'browserGrabExtractHover',
        'browserGrabViewportBridge',
        'browserGrabWatch'
      ])
    )

    this.browserSnapshot = targets.browserSnapshot.bind(targets)
    this.browserClick = navigation.browserClick.bind(navigation)
    this.browserGoto = navigation.browserGoto.bind(navigation)
    this.browserBack = navigation.browserBack.bind(navigation)
    this.browserReload = navigation.browserReload.bind(navigation)
    this.browserStop = navigation.browserStop.bind(navigation)
    this.browserFill = elements.browserFill.bind(elements)
    this.browserType = elements.browserType.bind(elements)
    this.browserSelect = elements.browserSelect.bind(elements)
    this.browserScroll = elements.browserScroll.bind(elements)
    this.browserHover = elements.browserHover.bind(elements)
    this.browserDrag = elements.browserDrag.bind(elements)
    this.browserUpload = elements.browserUpload.bind(elements)
    this.browserWait = elements.browserWait.bind(elements)
    this.browserCheck = elements.browserCheck.bind(elements)
    this.browserFocus = elements.browserFocus.bind(elements)
    this.browserClear = elements.browserClear.bind(elements)
    this.browserSelectAll = elements.browserSelectAll.bind(elements)
    this.browserKeypress = elements.browserKeypress.bind(elements)
    this.browserDblclick = elements.browserDblclick.bind(elements)
    this.browserScrollIntoView = elements.browserScrollIntoView.bind(elements)
    this.browserGet = elements.browserGet.bind(elements)
    this.browserIs = elements.browserIs.bind(elements)
    this.browserFind = elements.browserFind.bind(elements)
    this.browserHighlight = elements.browserHighlight.bind(elements)
    this.browserExec = elements.browserExec.bind(elements)
    Object.assign(
      this,
      boundCommands(pointer, [
        'browserKeyboardInsertText',
        'browserMouseMove',
        'browserMouseDown',
        'browserMouseClick',
        'browserMouseUp',
        'browserMouseWheel'
      ])
    )
    Object.assign(
      this,
      boundCommands(capture, [
        'browserScreenshot',
        'browserPdf',
        'browserFullScreenshot',
        'browserCaptureStart',
        'browserCaptureStop',
        'browserConsoleLog',
        'browserEval'
      ])
    )
    Object.assign(
      this,
      boundCommands(network, [
        'browserNetworkLog',
        'browserCookieGet',
        'browserCookieSet',
        'browserCookieDelete',
        'browserSetViewport',
        'browserSetGeolocation',
        'browserInterceptEnable',
        'browserInterceptDisable',
        'browserInterceptList',
        'browserSetDevice',
        'browserSetOffline',
        'browserSetHeaders',
        'browserSetCredentials',
        'browserSetMedia',
        'browserDownload'
      ])
    )
    this.browserForward = navigation.browserForward.bind(navigation)
    Object.assign(
      this,
      boundCommands(storage, [
        'browserClipboardRead',
        'browserClipboardWrite',
        'browserStorageLocalGet',
        'browserStorageLocalSet',
        'browserStorageLocalClear',
        'browserStorageSessionGet',
        'browserStorageSessionSet',
        'browserStorageSessionClear'
      ])
    )
    Object.assign(
      this,
      boundCommands(queries, [
        'browserTabList',
        'browserProceedCertificate',
        'browserTabShow',
        'browserTabCurrent',
        'browserTabAnnotations',
        'browserTabSwitch'
      ]),
      boundCommands(creation, ['browserTabCreate', 'browserOpenUrlOnClient']),
      boundCommands(close, ['browserTabClose']),
      boundCommands(profiles, [
        'browserTabSetProfile',
        'browserTabProfileShow',
        'browserTabProfileClone',
        'browserProfileList',
        'browserProfileCreate',
        'browserProfileDelete'
      ]),
      boundCommands(screencasts, ['browserScreencast']),
      boundCommands(dialogs, ['browserDialogAccept', 'browserDialogDismiss'])
    )
    wrapBrowserPageCommands({ commands: this, host, targets, queries })
  }
}
